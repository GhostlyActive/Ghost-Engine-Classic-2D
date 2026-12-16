#pragma once
#include "Display_Driver.h"
#include "Raycasting_Engine.h"
#include "Controls.h"


/* ============================================================================
 *  Raycasting_Map_Editor.h
 *
 *  Grid map editor for the RAYCAST path. The outer border is always wall
 *  (id 1); the inside cells can be changed by the player. Action 1 cycles the
 *  cell through empty, blue, green and red. Action 2 launches Load_Ray_Engine
 *  from the cursor cell, if it is empty.
 * ============================================================================ */


class buildMapEditor
{
public:
    // Never returns, because the raycaster that it starts does not either.
    void Load_Map_Editor(Adafruit_SSD1351& tft);

private:
    void draw_wall(Adafruit_SSD1351& tft, int row, int column) const;
    void draw_cursor(Adafruit_SSD1351& tft, bool is_visible) const;
    void move_cursor(Adafruit_SSD1351& tft, int rows, int columns);
    void change_cell(Adafruit_SSD1351& tft);

    int row_    = mapWidth  / 2;     // cursor cell
    int column_ = mapHeight / 2;
};
