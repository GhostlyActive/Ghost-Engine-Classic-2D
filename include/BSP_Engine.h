#pragma once
#include "BSP_Settings.h"
#include "Display_Driver.h"


/* ============================================================================
 *  BSP_Engine.h
 *
 *  Map generation:
 *      Recursive geometric splits (https://eskerda.com/bsp-dungeon-generation/)
 *      - originally JavaScript, ported to C and pruned for AVR.
 *
 *  Rendering:
 *      Inspired by Doom (1993):
 *          - true front-to-back BSP traversal
 *          - per-column xBuffer occlusion
 *          - perspective-correct (1/depth) wall column projection
 *      Plus a small camera-space clipper that removes the "wall behind the
 *      player still draws as a stripe" artifact.
 *
 *  All tunable knobs live in BSP_Settings.h.
 * ============================================================================ */


/* ----- Geometry types --------------------------------------------------- */

// 2D integer point. Used for wall edge endpoints during projection.
struct xy
{
    int x;
    int y;
};


// One BSP leaf sector. Position + size, color, and a wall flag bit.
//
// Kept small for AVR RAM (Mega 2560 has 8 KB SRAM). Derived geometry
// (corners, center point) is computed on demand by constexpr member
// functions below - the compiler inlines them, so no per-call cost.
struct Container
{
    int16_t  x       = 0;
    int16_t  y       = 0;
    int16_t  w       = 0;
    int16_t  h       = 0;
    uint16_t order   = 0;         // 1..rooms, stamped at build time
    uint16_t color   = BLACK;     // RGB565

    uint8_t  is_wall : 1;         // packed flag in one bitfield byte
    uint8_t  _pad    : 7;

    // Bitfield default member initialisers landed in C++20; we're on
    // C++17, so initialise them in a tiny constexpr default ctor.
    constexpr Container() : is_wall(0), _pad(0) {}

    // Derived geometry.
    constexpr int16_t cx() const { return x + w / 2; }
    constexpr int16_t cy() const { return y + h / 2; }

    constexpr xy edge_lu() const { return {x,     y    }; }
    constexpr xy edge_ru() const { return {x + w, y    }; }
    constexpr xy edge_ld() const { return {x,     y + h}; }
    constexpr xy edge_rd() const { return {x + w, y + h}; }
};


// BSP tree node. Inner nodes have lchild + rchild; leaves have both nullptr.
struct Tree
{
    Container leaf;
    Tree*     lchild;
    Tree*     rchild;
};


/* ----- View (camera + scene) -------------------------------------------- */

// Holds the player's camera state plus pointers into the map data.
//   leaves   - flat array of all leaf sectors. Wall flags are kept here.
//   bspRoot  - root of the BSP tree. Used for getPosition() lookups and
//              for the front-to-back render traversal.
// The two structures share leaf data (the tree builder copies leaves into
// `leaves`) so any wall flag must be set on `leaves`, not on the tree.
struct View
{
    int   rooms       = (1 << iteration);     // 2^iteration, compile-time
    float playerAngle = SPAWN_ANGLE;
    float FOV         = (5.0f * PI / 9.0f);   // 100 degrees

    // Derived from the two angles above. FieldOfView2Angle() updates them
    // once per frame, because sin, cos and tan are slow on AVR.
    float sinAngle    = 0.0f;
    float cosAngle    = 1.0f;
    float tanHalfFOV  = 1.0f;

    Tree* leaves;          // flat leaf array - wall data lives here
    Tree* bspRoot;         // root of the BSP tree
};


/* ----- Map building (public API) ---------------------------------------- */

// Build the BSP tree, allocate the flat leaf array, number the leaves.
// Internal helpers (geo_split, split_container, leaf flatten) are
// file-local statics inside BSP_Engine.cpp.
View Save_BSP_Engine();

// Find the leaf node whose AABB contains (x, y). Returns nullptr if (x, y)
// lies outside the map.
Tree* getPosition(int value_x, int value_y, Tree* node);


/* ----- Drawing pipeline ------------------------------------------------- */
//
// FillSegment   : writes one column strip given screen X positions and
//                 perpendicular depths at the two endpoints.
// DrawSegment   : projects a wall edge (two world endpoints) into screen
//                 space + near-plane clipping; then calls FillSegment.
// DrawWall      : picks the visible faces of a wall sector and draws them.
// RenderBSP     : true front-to-back BSP traversal with xBuffer occlusion.
// DrawMapBorder : the four outer walls, drawn after everything else.

void FillSegment(float dist_1, float dist_2,
                 int x_pos_1, int x_pos_2,
                 uint16_t color,
                 Adafruit_SSD1351& tft, const BSP_Player& P, const View& V);

void DrawSegment(xy edge1, xy edge2,
                 uint16_t color,
                 Adafruit_SSD1351& tft, const BSP_Player& P, const View& V);

void DrawWall(Tree* wall,
              Adafruit_SSD1351& tft, const BSP_Player& P, const View& V);

void RenderBSP(Tree* node,
               Adafruit_SSD1351& tft, const BSP_Player& P, const View& V);

void DrawMapBorder(Adafruit_SSD1351& tft, const BSP_Player& P, const View& V);


/* ----- View helpers ----------------------------------------------------- */

// Wraps V.playerAngle into [0, 2*PI) and updates the values derived from it.
// Takes V by reference so the changes persist on the caller's struct. Has to
// run before the first wall of a frame is drawn.
void FieldOfView2Angle(View& V);


/* ----- Background (sky / floor) ----------------------------------------- */
//
// Both helpers pick BLACK, SKY_COLOR or FLOOR_COLOR depending on
// ENABLE_FLOOR_AND_SKY at compile time. They are used:
//   - FillSegment, when a wall got smaller (delta redraw)
//   - Game_loop column cleanup, when a column lost its wall
//   - Game_loop initial frame, to lay down the horizon

// Paints a vertical column strip [y, y+h) with the appropriate background.
// Splits across screenHeight/2 so sky stays on top and floor on the bottom.
void paint_background_strip(Adafruit_SSD1351& tft, int x, int y, int h);

// Paints the entire screen with sky + floor (or solid black).
void paint_full_background(Adafruit_SSD1351& tft);


