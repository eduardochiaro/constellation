#pragma once
#include <pebble.h>

// Vector text in the watchface font (Oxanium, RESOURCE_ID_FONT) through
// pebble-fctx: any size, antialiased on color watches. Aplite has no heap for
// it and falls back to system fonts.
//
// `px` is the cap height in pixels. Text sits with its cap middle on `at.y`;
// `at.x` is its left edge, center or right edge, per `align`.

#define FTEXT_LABEL_PX 10   // top/bottom/weather labels
#define FTEXT_SMALL_PX 8    // moon view info lines

void ftext_init(void);
void ftext_deinit(void);

// Several strings in one fctx pass (one frame-sized buffer, not one per string).
void ftext_draw_n(GContext *ctx, const char *const *texts, const GPoint *at, int n,
                  int px, GTextAlignment align, GColor color);
void ftext_draw(GContext *ctx, const char *text, GPoint at, int px, GTextAlignment align, GColor color);

// TextLayer stand-in: white text, vertically centered in the frame. Keeps the
// pointer, like TextLayer, so pass a buffer that outlives the layer.
Layer *ftext_layer_create(GRect frame, int px, GTextAlignment align);
void ftext_layer_set_text(Layer *layer, const char *text);
void ftext_layer_destroy(Layer *layer);
