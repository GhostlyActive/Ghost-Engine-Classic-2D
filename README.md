# Ghost Engine Classic 2D

A first-person 3D engine in the style of the early 90s. It runs on an Arduino Mega 2560 and draws on a 128×128 pixel OLED.

<p align="center">
  <img src="Media/Game_update_2026.jpeg" width="600" alt="The engine on the OLED: colored walls in perspective, a frame counter in the top left corner and a minimap in the top right corner">
</p>

The player walks through a 3D view that is calculated from a flat 2D map. The board has a 16 MHz processor, 8 KB of RAM and no graphics hardware. A full picture would take up 32 KB, four times as much as there is, so the Arduino can never hold a finished frame in memory. It works out the picture column by column and sends each column straight to the display.

The project contains two separate renderers, each built around the technique of a classic game:

- **Raycasting**, as in *Wolfenstein 3D* (1992)
- **Binary space partitioning (BSP)**, as in *Doom* (1993)

Both can be started from the menu.

[Two ways to run it](#two-ways-to-run-it) · [How it works](#how-it-works) · [Changing the code](#changing-the-code) · [Controls](#controls) · [Settings](#settings) · [Code overview](#code-overview) · [Videos and background](#videos-and-background)


## Two ways to run it

You can run the project without any hardware in the simulator, or build it with an Arduino and a display. Both ways use exactly the same firmware.

|                  | [Simulator](#option-1-simulator)                                                                               | [Arduino and OLED](#option-2-arduino-and-oled)       |
| ---------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| **You need**     | Only a browser                                                                                                 | Arduino Mega 2560, SSD1351 OLED, buttons if you like |
| **How to start** | **[Open it online](https://ghostlyactive.github.io/Ghost-Engine-Classic-2D/)**, or run it on your own computer | Connect the display and upload the firmware          |
| **Good for**     | Trying it out, changing the code, measuring the speed                                                          | Seeing it on the real display                        |


## How it works

### From the map to the screen

The world is a flat map, like a floor plan. There are no 3D models in the code.

<p align="center">
  <img src="Media/Diagram_Map_To_Screen.svg" alt="Left: a map from above with the player and six walls marked A to F. Right: the picture the engine draws from this position, with the same walls marked.">
</p>

All walls have the same height, and the player cannot look up or down. Each of the 128 screen columns therefore shows one wall at most, and that wall can be drawn as a single vertical line. A close wall gives a tall line, a distant wall a short one. Side by side, the lines look like a room.

So the engine needs to know two things for every column: which wall is visible there, and how far away it is. The two renderers find the answer in different ways.


### Raycasting: one ray per column

The raycaster sends one ray into the map for each screen column. The ray moves from grid cell to grid cell until it hits a wall. The distance, measured in cells, sets the height of the line:

```
height = 256 / distance
```

<p align="center">
  <img src="Media/Diagram_Raycasting.svg" alt="Left: rays leave the player and stop at the first wall they hit. Right: the matching columns in the finished picture. The shortest ray belongs to the tallest line.">
</p>

The wall at A is 3.5 cells away and gets a line of 73 pixels. The wall at B is 17.5 cells away and gets only 14.

The distance is measured straight ahead, at a right angle to the screen. With the full length of the ray, flat walls would look curved, as if seen through a fisheye lens.

<p align="center">
  <img src="Media/Scene.png" width="245" alt="The raycaster running on the OLED">
  <img src="Media/Wolfenstein%203D.jpeg" width="461" alt="Screenshot of Wolfenstein 3D"><br>
  <sub>The raycaster on the OLED, and Wolfenstein 3D for comparison</sub>
</p>


### BSP: one wall after another

The BSP renderer works the other way round. It takes one wall at a time and calculates which columns it covers. This only gives a correct picture if near walls win over distant ones, so the order matters. Sorting all walls by distance in every frame would be slow. A BSP tree provides the order without any sorting.

#### Cutting up the map

When the game starts, the map is cut in half. Both halves are cut in half again, and after six rounds the map consists of 64 pieces, called sectors. Every cut becomes a node in a binary tree, with the two halves as its children.

<p align="center">
  <img src="Media/Diagram_BSP_Cuts.svg" alt="Five stages of the map with 1, 2, 4, 8 and 64 sectors. Below each stage is the matching binary tree.">
</p>

Doom places its cuts along the walls of a level. Here they always go through the middle, which is simpler and makes all sectors the same size. About one in five sectors is then filled with a wall in a random color, so the map looks different after every restart. A layout that would lock the player in is thrown away and drawn again.

#### Drawing from near to far

For each frame the engine walks through the tree, beginning with the first cut. At every cut it checks which side the player is on and visits that side first. A wall on the other side can never hide something on the player's side, so nothing has to be corrected later.

Each column is filled only once per frame. When a wall has taken a column, everything that follows is behind it and skips that column.

<p align="center">
  <img src="Media/Diagram_BSP_Order.svg" alt="Left: the 64 sectors numbered in the order they are visited, starting with the player's half of the map. Right: the picture after sector 4, 17 and 33, and the finished picture.">
</p>

The thick yellow line is the first cut. The 32 sectors on the player's side come first, then the other half. Wall 21 shows why this saves work: it stands behind wall 17, finds all of its columns taken, and is not drawn at all. The gray walls around the map come last and fill the columns that are still free.

#### Placing a wall on the screen

Seen from above, each side of a wall is a line between two points. For both points the engine calculates how far ahead of the player they are (`depth`) and how far to the side (`side`). This gives the two vertical edges of the wall on the screen:

```
column = 64 + 64 * side / (depth * tan(fov / 2))
height = 2400 / depth
```

Between the two edges the height changes evenly from column to column.

<p align="center">
  <img src="Media/Visual_Scene.png" width="230" alt="Sketch of three walls on the display, each with two vertical edges">
</p>

Walls that reach beyond the field of view are cut off at its border first. Without this step, a wall right next to the player would be stretched across the screen. The calculation is described in detail above `DrawSegment` in [`src/BSP_Engine.cpp`](src/BSP_Engine.cpp).


### Sending only what changed

The display is connected over SPI, a serial bus. Even at 8 MHz, the highest speed the Mega supports, sending a full frame takes 33 ms. The display keeps its last picture by itself, though, so both renderers only send the difference. They remember the height and color of every column and compare:

| Compared to the last frame       | What is sent                           |
| -------------------------------- | -------------------------------------- |
| Same color, same height          | Nothing                                |
| Same color, different height     | The strips at the top and the bottom   |
| Different color                  | The column is drawn again              |

<p align="center">
  <img src="Media/Diagram_Changed_Pixels.svg" alt="Two pictures in a row and the pixels that were sent to get from the first to the second: 3,316 of 16,384.">
</p>

The example shows a view with many walls. On average, turning sends about 1,000 pixels per frame and walking about 140. If the player stands still, almost nothing is sent.

The frame counter and the minimap have their own area, which the walls leave out. The map is drawn once, and after that only the marker of the player moves. Depending on the view, the BSP renderer reaches about 25 to 60 frames per second. All of these numbers were measured in the [simulator](#option-1-simulator).


### Fitting into 8 KB

This is how the 8,192 bytes of RAM are used while the BSP renderer is running:

| Used for                              |        Bytes |
| ------------------------------------- | -----------: |
| BSP tree, 127 nodes                   |        2,413 |
| List of the 64 sectors                |        1,090 |
| Map of the raycaster, 24×24 cells     |          576 |
| Column buffers                        |          640 |
| Arduino core, libraries and the rest  |    about 540 |
| Free for the stack                    |  about 2,930 |

The stack uses up to about 1,000 bytes of the free part. A tree node takes up 17 bytes. A seventh round of cuts would need more than 9 KB in total, so 64 sectors are the limit on this board.


## Option 1: Simulator

No Arduino, no display and no cables are needed. The simulator runs the compiled firmware on an emulated Arduino Mega in the browser. It is the same program that runs on the board, so the picture and the speed are the same as well.

<p align="center">
  <img src="Media/Simulator.png" alt="The simulator. At the top are the buttons BSP, Raycasting, Map editor and Start menu. Below are the emulated display with its buttons on the left, and the frame rate, the time per frame and the map number on the right.">
</p>

**Online:** [open the simulator](https://ghostlyactive.github.io/Ghost-Engine-Classic-2D/). Nothing has to be installed.

**On your own computer:** this is the way to go if you want to change the code. Clone this repository, install [PlatformIO](https://platformio.org/install) and [Bun](https://bun.sh), and start the script for your system. It builds the firmware and opens the simulator in the browser.

| System  | Start                                          |
| ------- | ---------------------------------------------- |
| Windows | Double-click `simulator/start-windows.bat`     |
| macOS   | Double-click `simulator/start-mac.command`     |
| Linux   | Run `./simulator/start-linux.sh` in a terminal |

The first start takes a few minutes, because PlatformIO downloads the compiler and the libraries.

The page starts with the BSP renderer. With the buttons at the top you can switch to the raycaster, to its map editor, or to the start menu that the real board shows.

The panel next to the display shows how long the board needs for a frame, what it spends the time on, and how much RAM is left. The map number selects one of the random maps for BSP, so a change can be tested on the same map again.

<p align="center">
  <img src="Media/Simulator_Comparison.jpeg" width="640" alt="Photo of the display next to the same scene in the simulator. Both show the same walls and 18 frames per second."><br>
  <sub>The same map and position on the display and in the simulator, with the firmware from the day of the photo</sub>
</p>

Every clock cycle of the processor is counted, including the transfer to the display. Only the colors look different, because the simulator does not imitate the tint of the OLED. The processor is emulated with [avr8js](https://github.com/wokwi/avr8js).


## Option 2: Arduino and OLED

You need an Arduino Mega 2560 and a 1.5" RGB OLED (128×128 pixels, SSD1351 driver, SPI). Six push buttons are optional, because the engine can also be controlled from the keyboard.

| Display       | Mega 2560                             |
| ------------- | ------------------------------------- |
| SCLK (CLK)    | 52                                    |
| MOSI (DIN)    | 51                                    |
| CS            | 10                                    |
| DC            | 9                                     |
| RST           | 8                                     |
| VCC, GND      | See the data sheet of your display    |

Each button connects its pin to GND. The internal pull-up resistors are switched on, so no extra resistors are needed. The pins are listed under [Controls](#controls).

Install [PlatformIO](https://platformio.org/install), either as an extension for VS Code or on the command line. Connect the board over USB, then build and upload the firmware:

```bash
git clone https://github.com/GhostlyActive/Ghost-Engine-Classic-2D.git
cd Ghost-Engine-Classic-2D
pio run -t upload
```

PlatformIO finds the board by itself. With the extension, open the project folder in VS Code and use the terminal of PlatformIO for these commands, because other terminals do not know `pio`. To control the engine from the keyboard, open the serial monitor with `pio device monitor`.


## Changing the code

Start the simulator [on your own computer](#option-1-simulator). It watches the source code, so changes show up by themselves and nothing has to be restarted:

1. Open a file in `src` or `include`, for example [`include/BSP_Settings.h`](include/BSP_Settings.h).
2. Change something, for example `WALL_DENSITY_PERCENT` from 22 to 40.
3. Save the file. After about two seconds, the page runs the new version on the same map, now with almost twice as many walls.
4. If the code has an error, the message of the compiler appears on the page. The last working version keeps running until the error is fixed.
5. To see if a change makes the engine faster, compare the time per frame on the same map number before and after.
6. When everything works, upload it to the board with `pio run -t upload`, if you have one.

The pins of the display and the buttons are also listed in [`simulator/src/emulator/wiring.ts`](simulator/src/emulator/wiring.ts). If you change them in `include`, change them there too. The simulator knows the pins 2 to 13. Others have to be added in [`board.ts`](simulator/src/emulator/board.ts) first.

The online version is updated automatically after every push to `main`, as long as the build and all tests succeed.


## Controls

**PLAY** starts the BSP renderer. The player begins in a corner of a random map and can walk around freely.

**RAYCAST** opens a map editor with 24×24 cells. It starts with an example map, which you can change and then enter in first person.

| Button   | Pin | Key | Menu           | PLAY         | Map editor           | Raycaster    |
| -------- | --- | --- | -------------- | ------------ | -------------------- | ------------ |
| Forward  | 2   | `w` | Select PLAY    | Walk forward | Cursor up            | Walk forward |
| Backward | 3   | `s` | Select RAYCAST | Walk back    | Cursor down          | Walk back    |
| Left     | 4   | `a` |                | Turn left    | Cursor left          | Turn left    |
| Right    | 5   | `d` |                | Turn right   | Cursor right         | Turn right   |
| Action 1 | 6   | `e` | Confirm        |              | Change the cell      |              |
| Action 2 | 7   | `q` |                |              | Start at the cursor  |              |

The keys work in the serial monitor at 115200 baud, and `h` prints a list of them. The buttons can be held down to keep walking, turning or moving the cursor. In the serial monitor, each key press is one step.

In the map editor, Action 1 switches a cell from empty to blue, green, red and back to empty. The raycaster only starts if the cell under the cursor is empty. To return to the menu, press the reset button on the board.


## Settings

The most important values for PLAY are in [`include/BSP_Settings.h`](include/BSP_Settings.h):

| Setting                | Default | Meaning                                         |
| ---------------------- | ------- | ----------------------------------------------- |
| `WALL_DENSITY_PERCENT` | 22      | Share of sectors that become walls, in percent  |
| `HOLD_MOVE_RATE`       | 3.0     | Walking speed per frame                         |
| `HOLD_TURN_RATE`       | 0.06    | Turning speed per frame, in radians             |
| `ENABLE_FLOOR_AND_SKY` | 1       | Colored floor and sky, or black if set to 0     |
| `ENABLE_FPS_COUNTER`   | 1       | Frame counter in the top left corner            |
| `ENABLE_MINIMAP`       | 1       | Minimap in the top right corner                 |

The field of view is part of `View` in [`include/BSP_Engine.h`](include/BSP_Engine.h). The raycaster has its own values in [`include/Raycasting_Settings.h`](include/Raycasting_Settings.h), and its example map is in [`src/Raycasting_Settings.cpp`](src/Raycasting_Settings.cpp).


## Code overview

| File                                                             | Content                                              |
| ---------------------------------------------------------------- | ---------------------------------------------------- |
| [`src/main.cpp`](src/main.cpp)                                   | Start-up of display, serial port and menu            |
| [`src/Menu.cpp`](src/Menu.cpp)                                   | Start menu                                           |
| [`src/Game.cpp`](src/Game.cpp)                                   | PLAY: map setup, movement, collision, minimap, FPS   |
| [`src/BSP_Engine.cpp`](src/BSP_Engine.cpp)                       | BSP tree and wall renderer                           |
| [`src/Raycasting_Engine.cpp`](src/Raycasting_Engine.cpp)         | Raycaster                                            |
| [`src/Raycasting_Map_Editor.cpp`](src/Raycasting_Map_Editor.cpp) | Map editor for the raycaster                         |
| [`src/Controls.cpp`](src/Controls.cpp)                           | Buttons and keyboard input                           |
| [`include/Display_Driver.h`](include/Display_Driver.h)           | Display pins and colors                              |
| [`simulator/`](simulator)                                        | Simulator for the browser                            |

A good starting point is `Game_loop` in [`src/Game.cpp`](src/Game.cpp). It shows one complete frame, from drawing the walls to reading the buttons.


## Videos and background

The engine started as my bachelor's thesis. The videos are from 2020 and show the original version:

- [Part 1: Raycasting](https://www.youtube.com/watch?v=qZ-Zb0XWOaE)
- [Part 2: Binary space partitioning](https://www.youtube.com/watch?v=hn20NuFTSxg)
- [Final part: The finished game](https://www.youtube.com/watch?v=XWTsxJl02wU)
- [Bonus: Rendering on an 8×32 LED matrix](https://www.youtube.com/watch?v=WRVSrZ5XRVQ)

<p align="center">
  <img src="Media/Final_Game.png" width="277" alt="The original game with a hand, a health display and a compass">
  <img src="Media/Map_Editor.jpeg" width="257" alt="The original map editor with an 8×8 grid, a crosshair and colored walls"><br>
  <sub>The original game and its map editor</sub>
</p>


## License

The project is released under the [MIT License](LICENSE). Parts of the raycaster are based on code by Lode Vandevenne and stay under the BSD 2-Clause License, see [`THIRD_PARTY_NOTICES.txt`](THIRD_PARTY_NOTICES.txt). The *Wolfenstein 3D* screenshot belongs to id Software and is not covered by these licenses.
