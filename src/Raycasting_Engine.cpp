#include "Raycasting_Engine.h"
#include "Frame_Marker.h"


/* ============================================================================
 *  Raycasting_Engine.cpp
 *
 *  Based on Lode's Computer Graphics Tutorial (vector/camera version):
 *      https://lodev.org/cgtutor/raycasting.html
 *
 *  What is different here:
 *      - Rays use whole numbers. The ATmega2560 has no hardware for floating
 *        point, so an addition takes about 110 clock cycles instead of 2.
 *      - The part of a ray that only depends on the view direction is kept
 *        until the player turns.
 *      - Only columns that have changed are sent to the display.
 *
 *  Fixed-point formats:
 *      Q8.8    distances and positions, 256 is one cell
 *      Q2.14   ray directions, 16384 is 1.0
 * ============================================================================ */


static constexpr uint16_t ONE_CELL = 256;                  // Q8.8

// Stands for the distance between two grid lines that a ray is parallel to.
// Larger than any distance on the map, but small enough to be added to one
// without an overflow.
static constexpr uint16_t NEVER = 200 * ONE_CELL;


// Everything about a ray that only depends on the view direction.
struct Ray
{
    uint16_t delta_x;      // distance from one row to the next, Q8.8
    uint16_t delta_y;      // distance from one column to the next, Q8.8
    int8_t   next_row;     // offset to the next cell in worldMap
    int8_t   next_column;
};


struct Hit
{
    uint16_t distance;     // straight ahead, not along the ray, Q8.8
    uint8_t  wall;         // wall id
};


// What a screen column shows at the moment.
struct Column
{
    uint8_t  height;
    uint16_t color;
};


/* ----- Casting rays ------------------------------------------------------ */

// 1 / |direction|, from Q2.14 to Q8.8. This is a long division of 2^22, one
// bit at a time. Because the numerator is a power of two, 16-bit numbers are
// enough, which takes a third of the time of a regular 32-bit division.
static uint16_t distance_per_cell(int16_t direction)
{
    constexpr uint32_t one = 1UL << 22;                    // 1.0 in Q2.14 * Q8.8

    const uint16_t size = direction < 0 ? -direction : direction;
    if (size <= one / NEVER) return NEVER;

    uint16_t remainder = one >> 16;
    uint16_t quotient  = 0;
    for (uint8_t bit = 0; bit < 16; ++bit)
    {
        remainder *= 2;
        quotient  *= 2;
        if (remainder >= size)
        {
            remainder -= size;
            quotient  += 1;
        }
    }
    return remainder >= size / 2 ? quotient + 1 : quotient;
}


// Part of the distance per cell, for a start point inside of a cell.
static uint16_t distance_to_line(uint16_t distance_per_cell, uint16_t part_of_cell)
{
    return (static_cast<uint32_t>(distance_per_cell) * part_of_cell + ONE_CELL / 2) / ONE_CELL;
}


// Prepares one ray per screen column, from the left to the right edge.
static void aim_rays(Ray (&rays)[screenWidth], float angle)
{
    constexpr float one = 1UL << 30;                       // 1.0 in Q2.30

    const float forward_x = cosf(angle);
    const float forward_y = sinf(angle);
    const float right_x   =  forward_y * RAY_PLANE;
    const float right_y   = -forward_x * RAY_PLANE;

    int32_t x = static_cast<int32_t>((forward_x - right_x) * one);
    int32_t y = static_cast<int32_t>((forward_y - right_y) * one);
    const int32_t step_x = static_cast<int32_t>(right_x * one) / (screenWidth / 2);
    const int32_t step_y = static_cast<int32_t>(right_y * one) / (screenWidth / 2);

    for (Ray& ray : rays)
    {
        ray.delta_x     = distance_per_cell(x >> 16);
        ray.delta_y     = distance_per_cell(y >> 16);
        ray.next_row    = x < 0 ? -mapHeight : mapHeight;
        ray.next_column = y < 0 ? -1 : 1;

        x += step_x;
        y += step_y;
    }
}


// Follows a ray from one grid line to the next until it reaches a wall (DDA).
static Hit cast_ray(const Ray& ray, uint16_t pos_x, uint16_t pos_y)
{
    const uint16_t in_cell_x = pos_x % ONE_CELL;
    const uint16_t in_cell_y = pos_y % ONE_CELL;

    const uint16_t to_line_x = ray.next_row    > 0 ? ONE_CELL - in_cell_x : in_cell_x;
    const uint16_t to_line_y = ray.next_column > 0 ? ONE_CELL - in_cell_y : in_cell_y;

    uint16_t distance_x = distance_to_line(ray.delta_x, to_line_x);
    uint16_t distance_y = distance_to_line(ray.delta_y, to_line_y);

    const uint8_t* cell = &worldMap[pos_x / ONE_CELL][pos_y / ONE_CELL];

    for (;;)
    {
        if (distance_x < distance_y)
        {
            cell += ray.next_row;
            if (*cell != 0) return { distance_x, *cell };
            distance_x += ray.delta_x;
        }
        else
        {
            cell += ray.next_column;
            if (*cell != 0) return { distance_y, *cell };
            distance_y += ray.delta_y;
        }
    }
}


/* ----- Drawing ----------------------------------------------------------- */

// 256 / distance. A wall closer than two cells fills the whole column.
static uint8_t wall_height(uint16_t distance)
{
    return distance > 2 * ONE_CELL ? UINT16_MAX / distance : screenHeight;
}


uint16_t wall_color(uint8_t wall)
{
    switch (wall)
    {
        case 2:  return BLUE;
        case 3:  return GREEN;
        case 4:  return RED;
        default: return WHITE;
    }
}


// Changes a column on the display from what it shows to what it should show.
static void update_column(Adafruit_SSD1351& tft, int x, Column& shown, const Column& wanted)
{
    // Odd heights do not split evenly around the center, so the lower strip
    // is not a mirror image of the upper one.
    const int top_old    = (screenHeight - shown.height) / 2;
    const int top_new    = (screenHeight - wanted.height) / 2;
    const int bottom_old = top_old + shown.height;
    const int bottom_new = top_new + wanted.height;

    if (shown.height > wanted.height)
    {
        tft.drawFastVLine(x, top_old,    top_new - top_old,       BLACK);
        tft.drawFastVLine(x, bottom_new, bottom_old - bottom_new, BLACK);
    }

    if (shown.color != wanted.color)
    {
        tft.drawFastVLine(x, top_new, wanted.height, wanted.color);
    }
    else if (shown.height < wanted.height)
    {
        tft.drawFastVLine(x, top_new,    top_old - top_new,       wanted.color);
        tft.drawFastVLine(x, bottom_old, bottom_new - bottom_old, wanted.color);
    }
    shown = wanted;
}


/* ----- Movement ---------------------------------------------------------- */

static bool is_free(float x, float y)
{
    return worldMap[static_cast<int>(x)][static_cast<int>(y)] == 0;
}


// Checks four points around the position, like the collision in PLAY.
static bool can_stand(float x, float y)
{
    return is_free(x + RAY_WALL_DISTANCE, y) && is_free(x - RAY_WALL_DISTANCE, y) &&
           is_free(x, y + RAY_WALL_DISTANCE) && is_free(x, y - RAY_WALL_DISTANCE);
}


// Both axes are checked on their own, so the player slides along a wall.
static void walk(Player& p, float distance)
{
    const float new_x = p.posX + cosf(p.angle) * distance;
    const float new_y = p.posY + sinf(p.angle) * distance;

    if (can_stand(new_x, p.posY)) p.posX = new_x;
    if (can_stand(p.posX, new_y)) p.posY = new_y;
}


// Distance or angle for this frame from a pair of opposite controls. A held
// button moves at a constant speed, a Serial keystroke by a fixed step.
static float read_axis(Bounce& plus, Bounce& minus, bool plus_key, bool minus_key,
                       float held_amount, float key_step)
{
    plus.update();
    minus.update();

    float amount = 0;
    if (plus.read()  == LOW) amount += held_amount;
    if (minus.read() == LOW) amount -= held_amount;
    if (plus_key)  amount += key_step;
    if (minus_key) amount -= key_step;
    return amount;
}


/* ----- Render + input loop ----------------------------------------------- */

void Load_Ray_Engine(Adafruit_SSD1351& tft, Player p)
{
    Ray    rays[screenWidth];
    Column columns[screenWidth] = {};

    tft.fillScreen(BLACK);
    Btn_setup();

    bool          has_turned = true;
    unsigned long last_input = micros();

    for (;;)
    {
        mark_phase(FramePhase::World);
        Serial_poll();
        if (has_turned) aim_rays(rays, p.angle);

        const uint16_t pos_x = p.posX * ONE_CELL + 0.5f;
        const uint16_t pos_y = p.posY * ONE_CELL + 0.5f;

        for (int x = 0; x < screenWidth; ++x)
        {
            const Hit    hit    = cast_ray(rays[x], pos_x, pos_y);
            const Column wanted = { wall_height(hit.distance), wall_color(hit.wall) };

            if (wanted.height != columns[x].height || wanted.color != columns[x].color)
                update_column(tft, x, columns[x], wanted);
        }

        mark_phase(FramePhase::Input);

        const unsigned long now     = micros();
        const float         seconds = (now - last_input) * 1e-6f;
        last_input = now;

        const float distance = read_axis(btn_Bounce_F, btn_Bounce_B, Serial_F(), Serial_B(),
                                         RAY_MOVE_SPEED * seconds, RAY_MOVE_STEP);
        const float turn     = read_axis(btn_Bounce_L, btn_Bounce_R, Serial_L(), Serial_R(),
                                         RAY_TURN_SPEED * seconds, RAY_TURN_STEP);

        if (distance != 0) walk(p, distance);

        has_turned = turn != 0;
        if (has_turned) p.angle = fmodf(p.angle + turn, 2.0f * PI);
    }
}
