#pragma once
#include <pebble.h>

// Health values, or -1 when there are none to read: the user refused the Health
// permission (the watch enforces it for manifest v2 apps), Pebble Health is
// off in the phone app, or the watch has no such sensor.

#if defined(PBL_HEALTH)

static inline int health_sum_today(HealthMetric metric) {
  if (!(health_service_metric_accessible(metric, time_start_of_today(), time(NULL)) & HealthServiceAccessibilityMaskAvailable)) {
    return -1;
  }
  return (int)health_service_sum_today(metric);
}

static inline int health_peek(HealthMetric metric) {
  time_t now = time(NULL);
  if (!(health_service_metric_accessible(metric, now, now) & HealthServiceAccessibilityMaskAvailable)) {
    return -1;
  }
  return (int)health_service_peek_current_value(metric);
}

#endif
