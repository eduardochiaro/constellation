#include "top_module.h"
#include "../utilities/ftext.h"

static Layer *s_day_layer = NULL;
static BitmapLayer *s_walk_icon_layer = NULL;
static GBitmap *s_walk_icon_bitmap = NULL;
static DateFormatType s_current_format = DATE_FORMAT_WEEKDAY;

void top_module_init(Window *window, GRect bounds, int text_y_offset, uint32_t walk_icon_res, int icon_y_offset) {
  Layer *window_layer = window_get_root_layer(window);
  
  // Create text layer
  s_day_layer = ftext_layer_create(GRect(0, bounds.size.h / 2 + text_y_offset, bounds.size.w, 24), FTEXT_LABEL_PX, GTextAlignmentCenter);
  if (s_day_layer) {
    layer_add_child(window_layer, s_day_layer);
  }
  
  // Create walking icon layer (initially hidden)
  s_walk_icon_bitmap = gbitmap_create_with_resource(walk_icon_res);
  s_walk_icon_layer = bitmap_layer_create(GRect(bounds.size.w / 2 + 20, bounds.size.h / 2 + icon_y_offset, 15, 15));
  if (s_walk_icon_layer) {
    bitmap_layer_set_bitmap(s_walk_icon_layer, s_walk_icon_bitmap);
    bitmap_layer_set_compositing_mode(s_walk_icon_layer, GCompOpSet);
    layer_set_hidden(bitmap_layer_get_layer(s_walk_icon_layer), true);
    layer_add_child(window_layer, bitmap_layer_get_layer(s_walk_icon_layer));
  }
}

void top_module_update(struct tm *tick_time, DateFormatType format, int step_count, int distance_walked, bool use_miles, int heart_rate) {
  if (!s_day_layer) return;
  
  static char buffer[20];
  format_date_string(buffer, sizeof(buffer), tick_time, format, step_count, distance_walked, use_miles, heart_rate);
  ftext_layer_set_text(s_day_layer, buffer);
  
  // Show walking icon for step count or distance format
  bool show_icon = (format == DATE_FORMAT_STEP_COUNT || format == DATE_FORMAT_DISTANCE);
  if (s_walk_icon_layer) {
    layer_set_hidden(bitmap_layer_get_layer(s_walk_icon_layer), !show_icon);
  }
  
  s_current_format = format;
}

void top_module_deinit(void) {
  if (s_day_layer) {
    ftext_layer_destroy(s_day_layer);
    s_day_layer = NULL;
  }
  
  if (s_walk_icon_layer) {
    bitmap_layer_destroy(s_walk_icon_layer);
    s_walk_icon_layer = NULL;
  }
  
  if (s_walk_icon_bitmap) {
    gbitmap_destroy(s_walk_icon_bitmap);
    s_walk_icon_bitmap = NULL;
  }
}
