#include "Raycasting_Map_Editor.h"


/* ============================================================================
 *  Raycasting_Map_Editor.cpp
 *
 *  Only draws what has changed. Drawing the whole map takes so long that
 *  short button presses would get lost in the meantime.
 * ============================================================================ */


namespace {

constexpr int      CELL_SIZE     = 3;
constexpr uint16_t CURSOR_LINES  = 0x528A;     // dark gray

// The cells are 5.5 pixels apart, so that all 24 of them fit on the display.
constexpr int cell_position(int index)
{
    return index * 11 / 2;
}

}  // namespace


void buildMapEditor::draw_wall(Adafruit_SSD1351& tft, int row, int column) const
{
    const uint8_t wall = worldMap[row][column];
    if (wall == 0) return;

    tft.fillRect(cell_position(column), cell_position(row), CELL_SIZE, CELL_SIZE, wall_color(wall));
}


// Frame around the cursor cell and two lines that lead to it.
void buildMapEditor::draw_cursor(Adafruit_SSD1351& tft, bool is_visible) const
{
    const int      x     = cell_position(column_);
    const int      y     = cell_position(row_);
    const uint16_t lines = is_visible ? CURSOR_LINES : BLACK;
    const uint16_t frame = is_visible ? WHITE : BLACK;

    tft.drawFastVLine(x + CELL_SIZE / 2, 0, SCREEN_HEIGHT, lines);
    tft.drawFastHLine(0, y + CELL_SIZE / 2, SCREEN_WIDTH, lines);
    tft.drawRect(x - 1, y - 1, CELL_SIZE + 2, CELL_SIZE + 2, frame);

    // The lines have crossed the walls in this row and column.
    for (int i = 0; i < mapWidth; ++i)
    {
        draw_wall(tft, i, column_);
        draw_wall(tft, row_, i);
    }
}


void buildMapEditor::move_cursor(Adafruit_SSD1351& tft, int rows, int columns)
{
    draw_cursor(tft, false);
    row_    = constrain(row_    + rows,    1, mapWidth  - 2);
    column_ = constrain(column_ + columns, 1, mapHeight - 2);
    draw_cursor(tft, true);
}


void buildMapEditor::change_cell(Adafruit_SSD1351& tft)
{
    uint8_t& cell = worldMap[row_][column_];
    switch (cell)
    {
        case 0:  cell = 2; break;
        case 2:  cell = 3; break;
        case 3:  cell = 4; break;
        default: cell = 0; break;
    }

    tft.fillRect(cell_position(column_), cell_position(row_), CELL_SIZE, CELL_SIZE, BLACK);
    draw_cursor(tft, true);
}


void buildMapEditor::Load_Map_Editor(Adafruit_SSD1351& tft)
{
    Btn_setup();
    tft.fillScreen(BLACK);

    for (int row = 0; row < mapWidth; ++row)
        for (int column = 0; column < mapHeight; ++column)
            draw_wall(tft, row, column);
    draw_cursor(tft, true);

    for (;;)
    {
        Serial_poll();

        if (Btn_repeats(btn_Bounce_F) || Serial_F()) move_cursor(tft, -1, 0);
        if (Btn_repeats(btn_Bounce_B) || Serial_B()) move_cursor(tft, 1, 0);
        if (Btn_repeats(btn_Bounce_L) || Serial_L()) move_cursor(tft, 0, -1);
        if (Btn_repeats(btn_Bounce_R) || Serial_R()) move_cursor(tft, 0, 1);

        btn_Bounce_A1.update();
        if (btn_Bounce_A1.fell() || Serial_A1()) change_cell(tft);

        btn_Bounce_A2.update();
        const bool starts = btn_Bounce_A2.fell() || Serial_A2();
        if (starts && worldMap[row_][column_] == 0)
        {
            Player p;
            p.posX = row_    + 0.5f;
            p.posY = column_ + 0.5f;
            Load_Ray_Engine(tft, p);
        }
    }
}
