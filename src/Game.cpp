#include "Game.h"
#include "Menu.h"
#include "Controls.h"
#include "Frame_Marker.h"


/* ============================================================================
 *  Game.cpp
 *
 *  Glue between the BSP renderer (BSP_Engine) and the input / world logic.
 *  All tunable numbers live in BSP_Settings.h.
 *
 *  Frame loop:
 *      Serial_poll()           // drain Serial -> one-shot flags
 *      FieldOfView2Angle(V)    // wrap player angle, update sin / cos / tan
 *      RenderBSP()             // draw the world for this frame
 *      DrawMapBorder()         // fill the remaining columns
 *      column cleanup          // erase stale columns
 *      input -> movement       // hold-poll buttons + Serial keystrokes
 * ============================================================================ */


/* ----- Wall palette ------------------------------------------------------ */

static const uint16_t WALL_COLORS[] = { RED, GREEN, BLUE, YELLOW, CYAN, MAGENTA };
static const int      NUM_WALL_COLORS = sizeof(WALL_COLORS) / sizeof(WALL_COLORS[0]);


/* ----- Wall lookup ------------------------------------------------------- */
//
// V.bspRoot (the BSP tree) and V.leaves (the flat leaf array) hold
// separate copies of each leaf. Wall flags are kept in V.leaves, so any
// collision or wall query must use the tree to locate the sector and then
// jump into V.leaves via the 'order' index.
static bool sector_is_wall_at(int x, int y, View& V)
{
    Tree* sect = getPosition(x, y, V.bspRoot);
    if (sect == nullptr) return true;          // out of bounds -> treat as wall

    int idx = sect->leaf.order - 1;
    if (idx < 0 || idx >= V.rooms) return true;

    return V.leaves[idx].leaf.is_wall;
}


// Player has a non-zero collision radius. The proposed center is rejected
// if either the center itself or any of the four cardinal points at
// +/- PLAYER_RADIUS lies inside a wall sector. This keeps the camera at
// least PLAYER_RADIUS units away from any wall face -> no "glued to the
// wall" perspective and no clipping through corners.
static bool player_blocked(int x, int y, View& V)
{
    if (sector_is_wall_at(x,                    y,                    V)) return true;
    if (sector_is_wall_at(x + PLAYER_RADIUS,    y,                    V)) return true;
    if (sector_is_wall_at(x - PLAYER_RADIUS,    y,                    V)) return true;
    if (sector_is_wall_at(x,                    y + PLAYER_RADIUS,    V)) return true;
    if (sector_is_wall_at(x,                    y - PLAYER_RADIUS,    V)) return true;
    return false;
}


// Try to move the player to (new_x, new_y). If blocked, slide along the
// blocking axis (move just X or just Y). If everything is blocked, stay put.
// This is the classic AABB slide collision response and prevents the
// "stuck in a corner" feeling on diagonal motion.
static void try_move(BSP_Player& P, View& V, int new_x, int new_y)
{
    if (!player_blocked(new_x, new_y, V))
    {
        P.player_px = new_x;
        P.player_py = new_y;
    }
    else if (!player_blocked(new_x, P.player_py, V))
    {
        P.player_px = new_x;
    }
    else if (!player_blocked(P.player_px, new_y, V))
    {
        P.player_py = new_y;
    }
}


/* ----- HUD overlays ------------------------------------------------------ */
//
// The renderer leaves the HUD areas out, so nothing paints over them. The map
// is drawn once. After that, only the player marker and the frame counter
// change. Both overlays can be switched off in BSP_Settings.h.

#if ENABLE_MINIMAP

static constexpr int MAP_X       = screenWidth - MINIMAP_SIZE - 1;   // inside the frame
static constexpr int MAP_Y       = 1;
static constexpr int MARKER_LINE = 5;

static_assert(static_cast<int32_t>(map_Size) * MINIMAP_SIZE <= INT16_MAX,
              "minimap coordinates have to fit into a 16-bit int");


// Player position and view direction in minimap pixels.
struct MapMarker
{
    int x;
    int y;
    int line_x;
    int line_y;
};


static int to_map(int world)
{
    return world * MINIMAP_SIZE / map_Size;
}


// Top-down map in the upper-right corner. Each BSP leaf that is a wall is
// drawn as a small filled rect in its wall color.
static void draw_minimap(Adafruit_SSD1351& tft, const View& V)
{
    tft.fillRect(MAP_X, MAP_Y, MINIMAP_SIZE, MINIMAP_SIZE, BLACK);
    tft.drawRect(MAP_X - 1, MAP_Y - 1, MINIMAP_BOX, MINIMAP_BOX, WHITE);

    for (int i = 0; i < V.rooms; ++i)
    {
        const Container& s = V.leaves[i].leaf;
        if (!s.is_wall) continue;

        const int x = to_map(s.x);
        const int y = to_map(s.y);
        tft.fillRect(MAP_X + x, MAP_Y + y, to_map(s.x + s.w) - x, to_map(s.y + s.h) - y, s.color);
    }
}


// Color of the map below a minimap pixel.
static uint16_t map_color_at(const View& V, int x, int y)
{
    constexpr int half_pixel = map_Size / MINIMAP_SIZE / 2;

    const Tree* sector = getPosition(x * map_Size / MINIMAP_SIZE + half_pixel,
                                     y * map_Size / MINIMAP_SIZE + half_pixel, V.bspRoot);
    const Container& leaf = V.leaves[sector->leaf.order - 1].leaf;
    return leaf.is_wall ? leaf.color : BLACK;
}


// Draws the player as a white dot with a short yellow line in the view
// direction, or brings back the map where the marker was.
static void paint_marker(Adafruit_SSD1351& tft, const View& V, const MapMarker& marker, bool is_visible)
{
    const auto paint = [&](int x, int y, uint16_t color)
    {
        if (x < 0 || y < 0 || x >= MINIMAP_SIZE || y >= MINIMAP_SIZE) return;
        tft.drawPixel(MAP_X + x, MAP_Y + y, is_visible ? color : map_color_at(V, x, y));
    };

    for (int i = 1; i <= MARKER_LINE; ++i)
        paint(marker.x + marker.line_x * i / MARKER_LINE,
              marker.y + marker.line_y * i / MARKER_LINE, YELLOW);

    paint(marker.x - 1, marker.y - 1, WHITE);
    paint(marker.x,     marker.y - 1, WHITE);
    paint(marker.x - 1, marker.y,     WHITE);
    paint(marker.x,     marker.y,     WHITE);
}


// Moves the marker if the player has moved or turned far enough to see it.
static void update_marker(Adafruit_SSD1351& tft, const BSP_Player& P, const View& V, MapMarker& shown)
{
    const MapMarker current = {
        to_map(P.player_px),
        to_map(P.player_py),
        static_cast<int>( V.cosAngle * MARKER_LINE),
        static_cast<int>(-V.sinAngle * MARKER_LINE),
    };

    if (current.x == shown.x && current.line_x == shown.line_x &&
        current.y == shown.y && current.line_y == shown.line_y) return;

    paint_marker(tft, V, shown, false);
    paint_marker(tft, V, current, true);
    shown = current;
}

#endif


#if ENABLE_FPS_COUNTER
// Counts the frames and refreshes the displayed value twice a second.
static void draw_fps(Adafruit_SSD1351& tft)
{
    constexpr unsigned long window_ms = 500;

    static unsigned long window_start = 0;
    static int           frame_count  = 0;

    ++frame_count;
    const unsigned long now     = millis();
    const unsigned long elapsed = now - window_start;
    if (elapsed < window_ms) return;

    const int fps = static_cast<int>(static_cast<uint32_t>(frame_count) * 1000UL / elapsed);
    window_start  = now;
    frame_count   = 0;

    tft.fillRect(0, 0, FPS_BOX_WIDTH, FPS_BOX_HEIGHT, BLACK);
    tft.setCursor(1, 1);
    tft.setTextSize(1);
    tft.setTextColor(WHITE);
    tft.print(fps);
}
#endif


/* ----- "Out of RAM" screen ----------------------------------------------- */

static void out_of_ram_screen(Adafruit_SSD1351& tft)
{
    tft.fillScreen(BLACK);
    tft.drawRect(0, 0, screenWidth, screenHeight, RED);
    tft.setTextColor(RED);
    tft.setTextSize(2);
    tft.setCursor(8, (screenHeight / 2) - 20);
    tft.println("OUT OF");
    tft.setCursor(40, (screenHeight / 2));
    tft.println("RAM");
    tft.setTextColor(YELLOW);
    tft.setTextSize(1);
    tft.setCursor(8, (screenHeight / 2) + 25);
    tft.print("iteration=");
    tft.println(iteration);
    delay(2500);
}


/* ----- World setup ------------------------------------------------------- */

// Turns random sectors into walls and keeps the spawn sector empty.
// Returns the number of free sectors.
static int scatter_walls(View& V, int spawnIdx)
{
    int free_sectors = 0;

    for (int i = 0; i < V.rooms; i++)
    {
        Container& sector = V.leaves[i].leaf;

        sector.is_wall = i != spawnIdx && random(0, 100) < WALL_DENSITY_PERCENT;
        sector.color   = sector.is_wall ? WALL_COLORS[random(0, NUM_WALL_COLORS)] : BLACK;

        if (!sector.is_wall) ++free_sectors;
    }
    return free_sectors;
}


// Counts the free sectors the player can walk to from `start`. Neighbors are
// found by looking up the point just past the middle of each side.
static int count_reachable(const View& V, int start)
{
    constexpr int max_sectors = 1 << iteration;

    bool    seen[max_sectors] = {};
    uint8_t todo[max_sectors];
    int     pending = 0;
    int     reached = 0;

    seen[start]     = true;
    todo[pending++] = start;

    while (pending > 0)
    {
        const Container& s = V.leaves[todo[--pending]].leaf;
        ++reached;

        const xy neighbors[] = {
            { s.x - 1,       s.cy()        },
            { s.x + s.w + 1, s.cy()        },
            { s.cx(),        s.y - 1       },
            { s.cx(),        s.y + s.h + 1 },
        };

        for (const xy& point : neighbors)
        {
            const Tree* neighbor = getPosition(point.x, point.y, V.bspRoot);
            if (neighbor == nullptr) continue;          // outside the map

            const int idx = neighbor->leaf.order - 1;
            if (seen[idx] || V.leaves[idx].leaf.is_wall) continue;

            seen[idx]       = true;
            todo[pending++] = idx;
        }
    }
    return reached;
}


/* ----- Game start: build world + place player ---------------------------- */

void Game_start(Adafruit_SSD1351& tft)
{
    View V = Save_BSP_Engine();

    if (V.leaves == nullptr || V.bspRoot == nullptr)
    {
        out_of_ram_screen(tft);
        Menu menu;
        menu.show(tft);
        return;
    }

    BSP_Player P;

    // Pick the spawn sector (the one containing the corner seed point)
    // BEFORE scattering walls, so we can guarantee it stays empty.
    int spawnIdx = 0;
    {
        Tree* sn = getPosition(SPAWN_SEED_X, SPAWN_SEED_Y, V.bspRoot);
        if (sn != nullptr)
        {
            int idx = sn->leaf.order - 1;
            if (idx >= 0 && idx < V.rooms) spawnIdx = idx;
        }
    }

    for (int attempt = 0; attempt < MAX_MAP_ATTEMPTS; ++attempt)
    {
        const int free_sectors = scatter_walls(V, spawnIdx);
        const int reachable    = count_reachable(V, spawnIdx);
        if (reachable * 100 >= free_sectors * MIN_REACHABLE_PERCENT) break;
    }

    P.player_px   = V.leaves[spawnIdx].leaf.cx();
    P.player_py   = V.leaves[spawnIdx].leaf.cy();
    V.playerAngle = SPAWN_ANGLE;

    Serial.print(F("[Scene] spawn idx=")); Serial.print(spawnIdx);
    Serial.print(F(" px="));               Serial.print(P.player_px);
    Serial.print(F(" py="));               Serial.println(P.player_py);

    Game_loop(tft, P, V);
}


/* ----- Render + input loop ---------------------------------------------- */

// Player's forward unit vector in world coordinates from the current view
// angle. World angle convention (atan2(-dy, dx)) means Y axis is flipped
// vs. textbook math, so the y component carries the minus sign. See
// BSP_Engine.cpp DrawSegment for the matching projection.
struct Vec2f { float x, y; };
static constexpr Vec2f forward_dir(float angle)
{
    return { cosf(angle), -sinf(angle) };
}


void Game_loop(Adafruit_SSD1351& tft, BSP_Player P, View V)
{
    Btn_setup();

    // Lay down the initial sky + floor (or solid black if disabled). All
    // subsequent frames are delta-redraws on top of this background.
    paint_full_background(tft);

#if ENABLE_MINIMAP
    draw_minimap(tft, V);
    MapMarker marker = {};
#endif

    for (;;)
    {
        // ----- Per-frame state -----
        mark_phase(FramePhase::World);
        Serial_poll();
        FieldOfView2Angle(V);

        // ----- Render -----
        RenderBSP(V.bspRoot, tft, P, V);
        DrawMapBorder(tft, P, V);

        // Repaint the sky/floor over any column that lost its wall this
        // frame. Without this, last frame's wall would linger.
        for (int x = 0; x < screenWidth; ++x)
        {
            if (!xBuffer[x])
            {
                if (yBuffer[x] != 0)
                {
                    const int top    = (screenHeight - 1) / 2 - yBuffer[x] / 2;
                    const int height = yBuffer[x] + 1;
                    paint_background_strip(tft, x, top, height);
                }
                yBuffer[x]     = 0;
                colorBuffer[x] = BLACK;
            }
        }
        memset(xBuffer, 0, screenWidth * sizeof(bool));

        // ----- HUD overlays -----
        mark_phase(FramePhase::Hud);
#if ENABLE_MINIMAP
        update_marker(tft, P, V, marker);
#endif
#if ENABLE_FPS_COUNTER
        draw_fps(tft);
#endif

        // ----- Input -----
        mark_phase(FramePhase::Input);
        btn_Bounce_F.update();
        btn_Bounce_B.update();
        btn_Bounce_L.update();
        btn_Bounce_R.update();

        const Vec2f fwd = forward_dir(V.playerAngle);

        // Forward / backward.
        //   Hardware button held -> continuous (per-frame) walk.
        //   Serial keystroke     -> single discrete step.
        if (btn_Bounce_F.read() == LOW)
            try_move(P, V,
                     P.player_px + static_cast<int>(fwd.x * HOLD_MOVE_RATE),
                     P.player_py + static_cast<int>(fwd.y * HOLD_MOVE_RATE));
        if (Serial_F())
            try_move(P, V,
                     P.player_px + static_cast<int>(fwd.x * SERIAL_MOVE_STEP),
                     P.player_py + static_cast<int>(fwd.y * SERIAL_MOVE_STEP));

        if (btn_Bounce_B.read() == LOW)
            try_move(P, V,
                     P.player_px - static_cast<int>(fwd.x * HOLD_MOVE_RATE),
                     P.player_py - static_cast<int>(fwd.y * HOLD_MOVE_RATE));
        if (Serial_B())
            try_move(P, V,
                     P.player_px - static_cast<int>(fwd.x * SERIAL_MOVE_STEP),
                     P.player_py - static_cast<int>(fwd.y * SERIAL_MOVE_STEP));

        // Rotation. Right turn = decrease angle (world rotates left on
        // screen, classic FPS feel). Left turn = increase angle.
        if (btn_Bounce_R.read() == LOW) V.playerAngle -= HOLD_TURN_RATE;
        if (Serial_R())                 V.playerAngle -= SERIAL_TURN_STEP;

        if (btn_Bounce_L.read() == LOW) V.playerAngle += HOLD_TURN_RATE;
        if (Serial_L())                 V.playerAngle += SERIAL_TURN_STEP;
    }
}
