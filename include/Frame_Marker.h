#pragma once
#include <Arduino.h>


/* ============================================================================
 *  Frame_Marker.h
 *
 *  Tells the simulator (see simulator/) which part of a frame is running, so
 *  it can show where the time goes. GPIOR0 is a spare register of the
 *  ATmega2560. Nothing is connected to it, so on the hardware a marker has no
 *  effect and costs two clock cycles.
 * ============================================================================ */


enum class FramePhase : uint8_t
{
    World = 1,     // also marks the start of a new frame
    Hud   = 2,
    Input = 3,
};


inline void mark_phase(FramePhase phase)
{
    GPIOR0 = static_cast<uint8_t>(phase);
}
