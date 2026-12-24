pub fn is_within_window(current_minutes: u16, start_minutes: u16, end_minutes: u16) -> bool {
    if start_minutes <= end_minutes {
        current_minutes >= start_minutes && current_minutes <= end_minutes
    } else {
        current_minutes >= start_minutes || current_minutes <= end_minutes
    }
}
