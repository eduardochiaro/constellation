#include "ftext.h"

typedef struct {
  const char *text;
  int16_t px;
  GTextAlignment align;
} FTextLayerData;

#if defined(PBL_PLATFORM_APLITE)

// ponytail: aplite keeps system fonts; fctx code plus the font index would
// not fit its ~8KB heap.
static GFont font_for(int px, int *mid, int *h) {
  if (px >= 18) {
    *mid = 16;
    *h = 32;
    return fonts_get_system_font(FONT_KEY_LECO_28_LIGHT_NUMBERS);
  }
  if (px >= 10) {
    *mid = 12;
    *h = 24;
    return fonts_get_system_font(FONT_KEY_GOTHIC_18_BOLD);
  }
  *mid = 9;
  *h = 18;
  return fonts_get_system_font(FONT_KEY_GOTHIC_14_BOLD);
}

void ftext_init(void) {
}

void ftext_deinit(void) {
}

void ftext_draw_n(GContext *ctx, const char *const *texts, const GPoint *at, int n,
                  int px, GTextAlignment align, GColor color) {
  int mid, h;
  GFont font = font_for(px, &mid, &h);
  const int w = PBL_DISPLAY_WIDTH;
  graphics_context_set_text_color(ctx, color);
  for (int i = 0; i < n; i++) {
    int x = at[i].x - (align == GTextAlignmentCenter ? w / 2 : align == GTextAlignmentRight ? w : 0);
    graphics_draw_text(ctx, texts[i], font, GRect(x, at[i].y - mid, w, h),
                       GTextOverflowModeTrailingEllipsis, align, NULL);
  }
}

#else

#include <pebble-fctx/fctx.h>
#include <pebble-fctx/ffont.h>

// Only the font's header, glyph index and table live in RAM. Each outline is
// read from flash into s_glyph as it is drawn: the whole font (~17KB) would
// take the heap fctx needs for its frame-sized buffer on 64KB watches.
static FFont *s_font;
static ResHandle s_font_res;
static uint32_t s_paths;   // where the outlines start in the resource
static uint8_t *s_glyph;   // sized to the largest outline

void ftext_init(void) {
  if (s_font) {
    return;
  }
  s_font_res = resource_get_handle(RESOURCE_ID_FONT);
  FFont head;
  resource_load_byte_range(s_font_res, 0, (uint8_t *)&head, sizeof(head));
  s_paths = sizeof(FFont) + head.glyph_index_length * sizeof(FGlyphRange) + head.glyph_table_length * sizeof(FGlyph);
  s_font = malloc(s_paths);
  if (!s_font) {
    return;
  }
  resource_load_byte_range(s_font_res, 0, (uint8_t *)s_font, s_paths);
  const FGlyph *g = (const FGlyph *)((uint8_t *)s_font + s_paths) - head.glyph_table_length;
  int max = 0;
  for (int k = 0; k < head.glyph_table_length; k++) {
    if (g[k].path_data_length > max) {
      max = g[k].path_data_length;
    }
  }
  s_glyph = malloc(max);
}

void ftext_deinit(void) {
  free(s_glyph);
  s_glyph = NULL;
  free(s_font);
  s_font = NULL;
}

// Next code point of a UTF-8 string (the font has nothing past U+FFFF).
static uint16_t next_cp(const uint8_t **p) {
  uint16_t cp = *(*p)++;
  if (cp >= 0xE0) {
    cp = (cp & 0x0F) << 12 | ((*p)[0] & 0x3F) << 6 | ((*p)[1] & 0x3F);
    *p += 2;
  } else if (cp >= 0xC0) {
    cp = (cp & 0x1F) << 6 | ((*p)[0] & 0x3F);
    *p += 1;
  }
  return cp;
}

// Draws `text` at the context offset, cap middle on it, aligned in font units.
static void draw_string(FContext *f, const char *text, GTextAlignment align) {
  fixed_t width = 0;
  for (const uint8_t *p = (const uint8_t *)text; *p;) {
    FGlyph *g = ffont_glyph_info(s_font, next_cp(&p));
    if (g) {
      width += g->horiz_adv_x;
    }
  }
  FPoint advance = { 0, -s_font->cap_height / 2 };
  if (align == GTextAlignmentCenter) {
    advance.x = -width / 2;
  } else if (align == GTextAlignmentRight) {
    advance.x = -width;
  }
  for (const uint8_t *p = (const uint8_t *)text; *p;) {
    FGlyph *g = ffont_glyph_info(s_font, next_cp(&p));
    if (!g) {
      continue;
    }
    resource_load_byte_range(s_font_res, s_paths + g->path_data_offset, s_glyph, g->path_data_length);
    fctx_draw_commands(f, advance, s_glyph, g->path_data_length);
    advance.x += g->horiz_adv_x;
  }
}

void ftext_draw_n(GContext *ctx, const char *const *texts, const GPoint *at, int n,
                  int px, GTextAlignment align, GColor color) {
  if (!s_glyph) {
    return;
  }
  FContext f;
  fctx_init_context(&f, ctx);
  fctx_set_text_cap_height(&f, s_font, px);
  fctx_set_fill_color(&f, color);
  fctx_begin_fill(&f);
  for (int i = 0; i < n; i++) {
    if (texts[i] && texts[i][0]) {
      fctx_set_offset(&f, FPointI(at[i].x, at[i].y));
      draw_string(&f, texts[i], align);
    }
  }
  fctx_end_fill(&f);
  fctx_deinit_context(&f);
}

#endif

void ftext_draw(GContext *ctx, const char *text, GPoint at, int px, GTextAlignment align, GColor color) {
  ftext_draw_n(ctx, &text, &at, 1, px, align, color);
}

static void layer_update_proc(Layer *layer, GContext *ctx) {
  FTextLayerData *d = layer_get_data(layer);
  if (!d->text || !d->text[0]) {
    return;
  }
  GRect b = layer_get_bounds(layer);
  int x = d->align == GTextAlignmentCenter ? b.size.w / 2 : d->align == GTextAlignmentRight ? b.size.w : 0;
  GPoint at = GPoint(x, b.size.h / 2);
#if !defined(PBL_PLATFORM_APLITE)
  at = layer_convert_point_to_screen(layer, at);  // fctx draws in screen space
#endif
  ftext_draw(ctx, d->text, at, d->px, d->align, GColorWhite);
}

Layer *ftext_layer_create(GRect frame, int px, GTextAlignment align) {
  Layer *layer = layer_create_with_data(frame, sizeof(FTextLayerData));
  if (layer) {
    FTextLayerData *d = layer_get_data(layer);
    *d = (FTextLayerData){ .text = NULL, .px = px, .align = align };
    layer_set_update_proc(layer, layer_update_proc);
  }
  return layer;
}

void ftext_layer_set_text(Layer *layer, const char *text) {
  if (!layer) {
    return;
  }
  FTextLayerData *d = layer_get_data(layer);
  d->text = text;
  layer_mark_dirty(layer);
}

void ftext_layer_destroy(Layer *layer) {
  layer_destroy(layer);
}
