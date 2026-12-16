#include "BSP_Engine.h"
#include <Arduino.h>


/* ============================================================================
 *  BSP_Engine.cpp
 *
 *  Sections:
 *      1) AVR free-RAM helper
 *      2) Map generation: BSP recursive split + leaf flattening (file-local)
 *      3) Spatial query: getPosition
 *      4) Build entry point: Save_BSP_Engine
 *      5) Renderer: FillSegment, DrawSegment, DrawWall, RenderBSP,
 *         DrawMapBorder
 *      6) View helpers: FieldOfView2Angle
 *      7) Background painting (sky / floor)
 *
 *  See BSP_Engine.h for the public API and BSP_Settings.h for tunables.
 * ============================================================================ */


/* ============================================================================
 *  1) Free-RAM helper for AVR
 * ============================================================================ */

extern int  __heap_start;
extern int* __brkval;

static int free_ram()
{
    int local;
    return reinterpret_cast<int>(&local) - (__brkval == 0 ? reinterpret_cast<int>(&__heap_start) : reinterpret_cast<int>(__brkval));
}


/* ============================================================================
 *  2) Map generation (all file-local)
 * ============================================================================ */

// Pair of containers returned from split_in_half.
struct Pair2
{
    Container a;
    Container b;
};


static Tree* new_leaf(Container leaf)
{
    Tree* node = (Tree*)malloc(sizeof(Tree));
    if (node == nullptr) return nullptr;
    node->leaf   = leaf;
    node->lchild = nullptr;
    node->rchild = nullptr;
    return node;
}


// Split a container into two halves (vertical or horizontal). Iterative,
// not recursive: thin containers used to make the recursive version blow
// the stack. Up to 16 randomised attempts, then a forced vertical split.
static Pair2 split_in_half(const Container& c)
{
    Pair2 r;

    for (int tries = 0; tries < 16; tries++)
    {
        int direction = random(0, 2);

        if (direction == 0)
        {
            // Vertical cut along X.
            r.a.x = c.x;             r.a.y = c.y;
            r.a.w = c.w / 2;         r.a.h = c.h;
            r.b.x = c.x + r.a.w;     r.b.y = c.y;
            r.b.w = c.w - r.a.w;     r.b.h = c.h;

            float r1 = static_cast<float>(r.a.w) / static_cast<float>(r.a.h);
            float r2 = static_cast<float>(r.b.w) / static_cast<float>(r.b.h);
            if (r1 >= 0.5f && r2 >= 0.5f) return r;
        }
        else
        {
            // Horizontal cut along Y.
            r.a.x = c.x;             r.a.y = c.y;
            r.a.w = c.w;             r.a.h = c.h / 2;
            r.b.x = c.x;             r.b.y = c.y + r.a.h;
            r.b.w = c.w;             r.b.h = c.h - r.a.h;

            float r1 = static_cast<float>(r.a.h) / static_cast<float>(r.a.w);
            float r2 = static_cast<float>(r.b.h) / static_cast<float>(r.b.w);
            if (r1 >= 1.0f && r2 >= 1.0f) return r;
        }
    }

    // Fallback: container is too skewed for the ratio constraint. Force a
    // vertical cut. Should not happen with map_Size = 600 and iteration <= 8.
    r.a.x = c.x;             r.a.y = c.y;
    r.a.w = c.w / 2;         r.a.h = c.h;
    r.b.x = c.x + r.a.w;     r.b.y = c.y;
    r.b.w = c.w - r.a.w;     r.b.h = c.h;
    return r;
}


// Recursively split a container `iter` times, building the BSP tree.
static Tree* build_bsp_tree(Container container, int iter)
{
    Tree* root = new_leaf(container);
    if (root == nullptr) return nullptr;

    if (iter != 0)
    {
        Pair2 sr = split_in_half(container);
        root->lchild = build_bsp_tree(sr.a, iter - 1);
        root->rchild = build_bsp_tree(sr.b, iter - 1);
    }

    return root;
}


// Walk the tree in-order, copy every leaf into `flat[]`, and stamp each leaf
// with a running 1..rooms serial number that getPosition() can use as an
// index into the same flat array. `step` is the running counter.
static void flatten_tree(Tree* node, Tree* flat, int* step)
{
    if (!node) return;

    if (!node->lchild && !node->rchild)
    {
        node->leaf.order     = *step;
        flat[*step - 1].leaf = node->leaf;
        (*step)++;
        return;
    }

    flatten_tree(node->lchild, flat, step);
    flatten_tree(node->rchild, flat, step);
}


/* ============================================================================
 *  3) Spatial query
 * ============================================================================ */

// Find the leaf node whose AABB contains (value_x, value_y). Recursive
// descent of the BSP tree.
Tree* getPosition(int value_x, int value_y, Tree* node)
{
    if (node->lchild == nullptr && node->rchild == nullptr)
        return node;

    if (node->lchild != nullptr &&
        node->lchild->leaf.x <= value_x &&
        (node->lchild->leaf.x + node->lchild->leaf.w) >= value_x &&
        node->lchild->leaf.y <= value_y &&
        (node->lchild->leaf.y + node->lchild->leaf.h) >= value_y)
    {
        return getPosition(value_x, value_y, node->lchild);
    }

    if (node->rchild != nullptr &&
        node->rchild->leaf.x <= value_x &&
        (node->rchild->leaf.x + node->rchild->leaf.w) >= value_x &&
        node->rchild->leaf.y <= value_y &&
        (node->rchild->leaf.y + node->rchild->leaf.h) >= value_y)
    {
        return getPosition(value_x, value_y, node->rchild);
    }

    return nullptr;
}


/* ============================================================================
 *  4) Build entry point
 * ============================================================================ */

View Save_BSP_Engine()
{
    View v;

    Serial.print(F("[BSP] iteration="));    Serial.print(iteration);
    Serial.print(F(" rooms="));             Serial.print(v.rooms);
    Serial.print(F(" sizeof(Tree)="));      Serial.print(static_cast<int>(sizeof(Tree)));
    Serial.print(F(" freeRAM_pre="));       Serial.println(free_ram());

    Tree* leaves = new Tree[v.rooms];

    if (leaves == nullptr)
    {
        Serial.println(F("[BSP] ERROR: 'new Tree[rooms]' returned nullptr - out of RAM."));
        v.leaves  = nullptr;
        v.bspRoot = nullptr;
        return v;
    }

    Container root_container;
    root_container.x = 0;
    root_container.y = 0;
    root_container.w = map_Size;
    root_container.h = map_Size;

    v.bspRoot = build_bsp_tree(root_container, iteration);

    if (v.bspRoot == nullptr)
    {
        Serial.println(F("[BSP] ERROR: build_bsp_tree returned nullptr - out of RAM."));
        delete[] leaves;
        v.leaves = nullptr;
        return v;
    }

    int step = 1;
    flatten_tree(v.bspRoot, leaves, &step);
    v.leaves = leaves;

    Serial.print(F("[BSP] freeRAM_post=")); Serial.println(free_ram());
    return v;
}


/* ============================================================================
 *  5) Renderer
 * ============================================================================ */


// First row of a column that shows the world. The rows above it belong to the
// FPS counter or to the minimap.
static int first_world_row(int x)
{
#if ENABLE_FPS_COUNTER
    if (x < FPS_BOX_WIDTH) return FPS_BOX_HEIGHT;
#endif
#if ENABLE_MINIMAP
    if (x >= screenWidth - MINIMAP_BOX) return MINIMAP_BOX;
#endif
    return 0;
}


// Draws a vertical strip of the world and leaves out the HUD areas.
static void draw_strip(Adafruit_SSD1351& tft, int x, int y, int h, uint16_t color)
{
    const int covered = first_world_row(x) - y;
    if (covered > 0)
    {
        y += covered;
        h -= covered;
    }
    if (h > 0) tft.drawFastVLine(x, y, h, color);
}


/* ----- 5a) FillSegment --------------------------------------------------
 *
 * Writes one wall column strip to the display.
 *
 * Inputs:
 *      dist_1, dist_2     perpendicular depth at each screen X endpoint
 *      x_pos_1, x_pos_2   screen X of each endpoint
 *
 * For every column from min(x_pos) to max(x_pos):
 *      lineHeight = WALL_PROJ_SCALE / depth          (perspective-correct)
 *      depth interpolated linearly in 1/depth        (NOT in depth itself,
 *                                                      that would warp)
 * ---------------------------------------------------------------------- */
void FillSegment(float dist_1, float dist_2,
                 int x_pos_1, int x_pos_2,
                 uint16_t color,
                 Adafruit_SSD1351& tft, const BSP_Player& P, const View& V)
{
    // Endpoints can arrive in either screen-X order. Without swapping the
    // for-loop below would run zero times -> visible gap on the wall.
    if (x_pos_1 > x_pos_2)
    {
        int   tx = x_pos_1; x_pos_1 = x_pos_2; x_pos_2 = tx;
        float td = dist_1;  dist_1  = dist_2;  dist_2  = td;
    }

    int pos_diff = x_pos_2 - x_pos_1;
    if (pos_diff == 0) pos_diff = 1;        // 1-column wall, avoid div by zero

    // Clamp depth to >= 1 so 1/depth never blows up. With near-plane clipping
    // in DrawSegment, depths are already >= NEAR_PLANE_DEPTH; this is the
    // last safety net.
    const float minD = 1.0f;
    float inv_d_1 = 1.0f / (dist_1 < minD ? minD : dist_1);
    float inv_d_2 = 1.0f / (dist_2 < minD ? minD : dist_2);

    float inv_step = (inv_d_2 - inv_d_1) / static_cast<float>(pos_diff);
    float inv_d    = inv_d_1;

    const int screenH = screenHeight;

    for (int x = x_pos_1; x <= x_pos_2; x++)
    {
        int lineHeight = static_cast<int>(WALL_PROJ_SCALE * inv_d);
        if (lineHeight > screenH) lineHeight = screenH;
        if (lineHeight < 0)       lineHeight = 0;

        // xBuffer occlusion: if a closer wall already filled this column,
        // skip. This is the per-column z-buffer used by Doom.
        if (xBuffer[x] == false)
        {
            // -- Delta redraw -- only push to SPI when something actually
            // changed since last frame. Big speedup at low rotation rates.
            //
            // Walls are centered vertically: top = (screenH - lineHeight)/2,
            // bottom = top + lineHeight. The strip above the wall is the
            // sky region; the strip below is the floor region.
            if (yBuffer[x] != lineHeight)
            {
                if (colorBuffer[x] == color)
                {
                    // Same color, only height changed: paint the difference.
                    // Odd heights do not split evenly around the center, so
                    // the lower strip is not a mirror image of the upper one.
                    const int top_old    = (screenH - yBuffer[x]) / 2;
                    const int top_new    = (screenH - lineHeight) / 2;
                    const int bottom_old = top_old + yBuffer[x];
                    const int bottom_new = top_new + lineHeight;

                    if (lineHeight < yBuffer[x])
                    {
                        // Wall got smaller -> reveal sky/floor strips.
                        // Above-wall strip is fully in the sky region;
                        // below-wall strip is fully in the floor region
                        // (walls are centered around screenH/2).
#if ENABLE_FLOOR_AND_SKY
                        draw_strip(tft, x, top_old,    top_new - top_old,       SKY_COLOR);
                        draw_strip(tft, x, bottom_new, bottom_old - bottom_new, FLOOR_COLOR);
#else
                        draw_strip(tft, x, top_old,    top_new - top_old,       BLACK);
                        draw_strip(tft, x, bottom_new, bottom_old - bottom_new, BLACK);
#endif
                    }
                    else
                    {
                        // Wall got bigger -> paint wall over the revealed strips.
                        draw_strip(tft, x, top_new,    top_old - top_new,       color);
                        draw_strip(tft, x, bottom_old, bottom_new - bottom_old, color);
                    }
                }
                else
                {
                    // Different color and different height -> repaint the
                    // entire column: sky on top, wall in the middle, floor
                    // on the bottom.
                    int top    = (screenH - lineHeight) / 2;
                    int bottom = top + lineHeight;

                    paint_background_strip(tft, x, 0,      top);
                    draw_strip(tft, x, top, lineHeight, color);
                    paint_background_strip(tft, x, bottom, screenH - bottom);
                }
            }
            else if (colorBuffer[x] != color)
            {
                // Same height, just a color change. Wall area only.
                int top = (screenH - lineHeight) / 2;
                draw_strip(tft, x, top, lineHeight, color);
            }

            yBuffer[x]     = lineHeight;
            colorBuffer[x] = color;
            xBuffer[x]     = true;
        }

        inv_d += inv_step;
    }
}


/* ----- 5b) DrawSegment --------------------------------------------------
 *
 * Projects a wall edge (two world points) into screen space and hands the
 * result to FillSegment. The pipeline:
 *
 *   1) Transform endpoints into camera space.
 *           forward = ( cos(angle), -sin(angle) )       (Y axis is screen-flipped)
 *           right   = ( sin(angle),  cos(angle) )
 *           depth   = v . forward
 *           lateral = v . right
 *
 *   2) Clip the segment against three half-spaces (Sutherland-Hodgman).
 *           - near plane    :  depth >= NEAR_PLANE_DEPTH
 *           - right FOV ray :  depth * tan(FOV/2) - lat >= 0
 *           - left  FOV ray :  depth * tan(FOV/2) + lat >= 0
 *      If the segment is fully outside any plane, skip the wall.
 *      Otherwise endpoints outside the plane are linearly interpolated to
 *      the plane.
 *
 *   3) Project the (now in-FOV, in-front-of-camera) endpoints to screen X:
 *           screen_x = w/2 + (lateral / depth) / tan(FOV/2) * (w/2)
 *
 *   4) Hand off to FillSegment.
 *
 * Why a full FOV clip and not just a near-plane clip:
 *   With only a near-plane clip, walls that extend past the side of the
 *   FOV got pulled forward to depth = NEAR_PLANE = 1, which then projected
 *   to the screen edge with line height SCALE / 1 = full screen. Walls
 *   along the side appeared "in your face" and their height collapsed to
 *   the actual wall depth only well inside the screen, giving the
 *   "wall stretched into the middle" look.
 *
 *   FOV-cone clipping puts the side endpoint exactly where the wall
 *   crosses the FOV ray, so the line height at the screen edge is the
 *   correct depth at that ray, not 1.
 * ---------------------------------------------------------------------- */

// Clip a wall segment in (depth, lat) camera space against one half-space.
//   inside region  =  { (d, l) : A*d + B*l + C >= 0 }
// Returns false if the segment is entirely outside (caller should skip the
// wall). Endpoints outside the half-space are linearly moved onto the plane.
static bool clip_plane(float& d1, float& l1,
                       float& d2, float& l2,
                       float A, float B, float C)
{
    float s1 = A * d1 + B * l1 + C;
    float s2 = A * d2 + B * l2 + C;
    if (s1 < 0 && s2 < 0) return false;
    if (s1 < 0)
    {
        float t = s1 / (s1 - s2);
        d1 += t * (d2 - d1);
        l1 += t * (l2 - l1);
    }
    else if (s2 < 0)
    {
        float t = s2 / (s2 - s1);
        d2 += t * (d1 - d2);
        l2 += t * (l1 - l2);
    }
    return true;
}


void DrawSegment(xy edge1, xy edge2,
                 uint16_t color,
                 Adafruit_SSD1351& tft, const BSP_Player& P, const View& V)
{
    // (1) world -> camera space.
    float vx1 = static_cast<float>(edge1.x) - static_cast<float>(P.player_px);
    float vy1 = static_cast<float>(edge1.y) - static_cast<float>(P.player_py);
    float vx2 = static_cast<float>(edge2.x) - static_cast<float>(P.player_px);
    float vy2 = static_cast<float>(edge2.y) - static_cast<float>(P.player_py);

    float fx =  V.cosAngle;
    float fy = -V.sinAngle;
    float rx =  V.sinAngle;
    float ry =  V.cosAngle;

    float depth1 = vx1 * fx + vy1 * fy;
    float lat1   = vx1 * rx + vy1 * ry;
    float depth2 = vx2 * fx + vy2 * fy;
    float lat2   = vx2 * rx + vy2 * ry;

    // (2) clip against the three planes of the camera frustum.
    const float tan_half = V.tanHalfFOV;

    // near plane:  depth - NEAR_PLANE_DEPTH >= 0
    if (!clip_plane(depth1, lat1, depth2, lat2, 1.0f, 0.0f, -NEAR_PLANE_DEPTH))
        return;

    // right FOV: depth*tan_half - lat >= 0  (lat <= +tan_half * depth)
    if (!clip_plane(depth1, lat1, depth2, lat2, tan_half, -1.0f, 0.0f))
        return;

    // left  FOV: depth*tan_half + lat >= 0  (lat >= -tan_half * depth)
    if (!clip_plane(depth1, lat1, depth2, lat2, tan_half, 1.0f, 0.0f))
        return;

    // (3) project to screen X.
    const float halfW = static_cast<float>(screenWidth) * 0.5f;
    const float invTanHalfF = 1.0f / tan_half;

    int pos1 = static_cast<int>(halfW + (lat1 / depth1) * halfW * invTanHalfF);
    int pos2 = static_cast<int>(halfW + (lat2 / depth2) * halfW * invTanHalfF);

    // Defensive clamp - after clipping these should already be in range,
    // but float rounding can bite at the FOV edge.
    if (pos1 < 0)               pos1 = 0;
    if (pos1 > screenWidth - 1) pos1 = screenWidth - 1;
    if (pos2 < 0)               pos2 = 0;
    if (pos2 > screenWidth - 1) pos2 = screenWidth - 1;

    // (4) draw.
    FillSegment(depth1, depth2, pos1, pos2, color, tft, P, V);
}


/* ----- 5c) DrawWall -----------------------------------------------------
 *
 * For a single BSP leaf containing a wall, work out which 1-2 sides face
 * the player and draw them. There are 8 octant cases; the layout below
 * mirrors them in code order.
 * ---------------------------------------------------------------------- */
void DrawWall(Tree* wall, Adafruit_SSD1351& tft, const BSP_Player& P, const View& V)
{
    if (!wall->leaf.is_wall) return;

    const Container& W = wall->leaf;

    if (P.player_px <= W.x)
    {
        // Player is to the LEFT of the wall.

        if (P.player_py > (W.y + W.h))
        {
            // Player is below-left  -> see LEFT face + BOTTOM face.
            DrawSegment(W.edge_lu(), W.edge_ld(), W.color, tft, P, V);
            DrawSegment(W.edge_ld(), W.edge_rd(), W.color, tft, P, V);
        }
        else if (P.player_py < W.y)
        {
            // Player is above-left  -> see LEFT face + TOP face.
            DrawSegment(W.edge_lu(), W.edge_ld(), W.color, tft, P, V);
            DrawSegment(W.edge_ru(), W.edge_lu(), W.color, tft, P, V);
        }
        else
        {
            // Player is due-left    -> see LEFT face only.
            DrawSegment(W.edge_lu(), W.edge_ld(), W.color, tft, P, V);
        }
    }
    else if (P.player_px > (W.x + W.w))
    {
        // Player is to the RIGHT of the wall.

        if (P.player_py > (W.y + W.h))
        {
            // Player is below-right -> see RIGHT face + BOTTOM face.
            DrawSegment(W.edge_rd(), W.edge_ru(), W.color, tft, P, V);
            DrawSegment(W.edge_ld(), W.edge_rd(), W.color, tft, P, V);
        }
        else if (P.player_py < W.y)
        {
            // Player is above-right -> see RIGHT face + TOP face.
            DrawSegment(W.edge_rd(), W.edge_ru(), W.color, tft, P, V);
            DrawSegment(W.edge_ru(), W.edge_lu(), W.color, tft, P, V);
        }
        else
        {
            // Player is due-right   -> see RIGHT face only.
            DrawSegment(W.edge_rd(), W.edge_ru(), W.color, tft, P, V);
        }
    }
    else
    {
        // Player's X is between the wall's X edges.

        if (P.player_py <= W.y)
        {
            // Player is straight ABOVE -> see TOP face.
            DrawSegment(W.edge_ru(), W.edge_lu(), W.color, tft, P, V);
        }
        else if (P.player_py >= (W.y + W.h))
        {
            // Player is straight BELOW -> see BOTTOM face.
            DrawSegment(W.edge_ld(), W.edge_rd(), W.color, tft, P, V);
        }
        // else: player is INSIDE the wall sector. Should not happen with
        // PLAYER_RADIUS collision; if it does, draw nothing rather than
        // guessing which face is "outside".
    }
}


/* ----- 5d) RenderBSP ----------------------------------------------------
 *
 * True Doom-style front-to-back BSP traversal. At every inner node:
 *      same X -> horizontal split (Y-axis)
 *      same Y -> vertical split   (X-axis)
 * Render the side the player is on first, then the far side. Combined
 * with the per-column xBuffer, this gives correct visibility without
 * any explicit depth sorting.
 *
 * IMPORTANT: at a leaf we look up the wall data in V.leaves (the flat
 * leaves array), not in bspRoot - that's where the random walls
 * were written by Game_start.
 * ---------------------------------------------------------------------- */
void RenderBSP(Tree* node, Adafruit_SSD1351& tft, const BSP_Player& P, const View& V)
{
    if (node == nullptr) return;

    if (node->lchild == nullptr && node->rchild == nullptr)
    {
        int idx = node->leaf.order - 1;
        if (idx >= 0 && idx < V.rooms) DrawWall(&V.leaves[idx], tft, P, V);
        return;
    }

    Tree* L = node->lchild;
    Tree* R = node->rchild;

    if (L == nullptr || R == nullptr)
    {
        if (L != nullptr) RenderBSP(L, tft, P, V);
        if (R != nullptr) RenderBSP(R, tft, P, V);
        return;
    }

    bool nearIsLeft;
    if (L->leaf.x != R->leaf.x)
        nearIsLeft = (P.player_px < R->leaf.x);   // vertical split at x = R.x
    else
        nearIsLeft = (P.player_py < R->leaf.y);   // horizontal split at y = R.y

    if (nearIsLeft)
    {
        RenderBSP(L, tft, P, V);   // near side first
        RenderBSP(R, tft, P, V);   // far side, occluded by xBuffer
    }
    else
    {
        RenderBSP(R, tft, P, V);
        RenderBSP(L, tft, P, V);
    }
}


/* ----- 5e) DrawMapBorder ------------------------------------------------
 *
 * The player cannot walk past the edge of the map. These four walls make
 * that limit visible. They enclose all sectors, so they have to be drawn
 * last and only fill the columns that are still free.
 * ---------------------------------------------------------------------- */
void DrawMapBorder(Adafruit_SSD1351& tft, const BSP_Player& P, const View& V)
{
    constexpr xy lu = {0,        0       };
    constexpr xy ru = {map_Size, 0       };
    constexpr xy rd = {map_Size, map_Size};
    constexpr xy ld = {0,        map_Size};

    DrawSegment(lu, ru, BORDER_COLOR, tft, P, V);
    DrawSegment(ru, rd, BORDER_COLOR, tft, P, V);
    DrawSegment(rd, ld, BORDER_COLOR, tft, P, V);
    DrawSegment(ld, lu, BORDER_COLOR, tft, P, V);
}


/* ============================================================================
 *  6) View helpers
 * ============================================================================ */

void FieldOfView2Angle(View& V)
{
    V.playerAngle = fmodf(V.playerAngle, 2.0f * PI);
    if (V.playerAngle < 0) V.playerAngle += 2.0f * PI;

    V.sinAngle   = sinf(V.playerAngle);
    V.cosAngle   = cosf(V.playerAngle);
    V.tanHalfFOV = tanf(V.FOV * 0.5f);
}


/* ============================================================================
 *  7) Background painting (sky / floor)
 * ============================================================================ */

void paint_background_strip(Adafruit_SSD1351& tft, int x, int y, int h)
{
    if (h <= 0) return;

#if ENABLE_FLOOR_AND_SKY
    const int mid    = screenHeight / 2;
    const int bottom = y + h;

    if (bottom <= mid)
    {
        draw_strip(tft, x, y, h, SKY_COLOR);
    }
    else if (y >= mid)
    {
        draw_strip(tft, x, y, h, FLOOR_COLOR);
    }
    else
    {
        // Strip straddles the horizon: paint two sub-strips.
        draw_strip(tft, x, y,    mid - y,      SKY_COLOR);
        draw_strip(tft, x, mid,  bottom - mid, FLOOR_COLOR);
    }
#else
    draw_strip(tft, x, y, h, BLACK);
#endif
}


void paint_full_background(Adafruit_SSD1351& tft)
{
#if ENABLE_FLOOR_AND_SKY
    const int mid = screenHeight / 2;
    tft.fillRect(0, 0,   screenWidth, mid,                 SKY_COLOR);
    tft.fillRect(0, mid, screenWidth, screenHeight - mid,  FLOOR_COLOR);
#else
    tft.fillScreen(BLACK);
#endif
}
