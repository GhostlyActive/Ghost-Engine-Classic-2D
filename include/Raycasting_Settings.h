#pragma once

#include <Arduino.h>      // PI
#include <stdint.h>


/* ============================================================================
 *  Raycasting_Settings.h
 *
 *  Settings for the Lode-style raycaster path (the RAYCAST menu entry).
 *  The BSP engine has its own settings in BSP_Settings.h - the two paths
 *  intentionally don't share state.
 * ============================================================================ */


// OLED resolution. Defined here as well, so the raycaster path does not depend
// on BSP_Settings.h. A file that needs both headers has to include
// BSP_Settings.h first, otherwise these macros replace the names of its
// constants and the build fails.
#ifndef screenWidth
#define screenWidth   128
#endif
#ifndef screenHeight
#define screenHeight  128
#endif

#define mapWidth   24
#define mapHeight  24


// Live grid edited by Raycasting_Map_Editor, sampled by Raycasting_Engine.
// The first index is the row, the second one the column.
//   0 = empty, 1..4 = wall ids (see wall_color in Raycasting_Engine.cpp)
// It starts with an example map. The outer cells always have to be walls.
extern uint8_t worldMap[mapWidth][mapHeight];


/* ----- View and movement ------------------------------------------------- */

// Half the width of the view at a distance of one cell. 0.66 gives a field of
// view of about 66 degrees.
constexpr float RAY_PLANE = 0.66f;

// Speed while a hardware button is held, in cells and radians per second. It
// does not depend on the frame rate.
constexpr float RAY_MOVE_SPEED = 3.0f;
constexpr float RAY_TURN_SPEED = 2.2f;

// Step for a single keystroke in the Serial Monitor.
constexpr float RAY_MOVE_STEP = 0.25f;
constexpr float RAY_TURN_STEP = 0.2f;

// Distance in cells that the player keeps from a wall.
constexpr float RAY_WALL_DISTANCE = 0.2f;


// Player state for the raycaster. The position is in cells. At an angle of PI
// the player looks towards the top of the map, smaller angles turn right.
struct Player
{
    float posX  = mapWidth  / 2 + 0.5f;     // row
    float posY  = mapHeight / 2 + 0.5f;     // column
    float angle = PI;
};
