pub const BUBBLE_SIZE: f64 = 400.0;
const BUBBLE_MARGIN: f64 = 40.0;

/// Top-left of the camera window, in logical pixels, inside the monitor work area.
pub fn bubble_origin(
    work_x: f64,
    work_y: f64,
    work_width: f64,
    work_height: f64,
    corner: &str,
) -> (f64, f64) {
    let x = if corner.ends_with("left") {
        work_x + BUBBLE_MARGIN
    } else {
        work_x + work_width - BUBBLE_SIZE - BUBBLE_MARGIN
    };
    let y = if corner.starts_with("top") {
        work_y + BUBBLE_MARGIN
    } else {
        work_y + work_height - BUBBLE_SIZE - BUBBLE_MARGIN
    };
    (x, y)
}

pub fn logical_work_area(x: i32, y: i32, width: u32, height: u32, scale: f64) -> (f64, f64, f64, f64) {
    let scale = if scale.is_finite() && scale > 0.0 {
        scale
    } else {
        1.0
    };
    (
        f64::from(x) / scale,
        f64::from(y) / scale,
        f64::from(width) / scale,
        f64::from(height) / scale,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn corners_stay_inside_the_work_area() {
        let (x, y) = bubble_origin(0.0, 0.0, 1440.0, 900.0, "bottom-right");
        assert_eq!(x, 1440.0 - BUBBLE_SIZE - BUBBLE_MARGIN);
        assert_eq!(y, 900.0 - BUBBLE_SIZE - BUBBLE_MARGIN);

        let (x, y) = bubble_origin(10.0, 20.0, 1440.0, 900.0, "top-left");
        assert_eq!((x, y), (50.0, 60.0));

        let (x, y) = bubble_origin(0.0, 0.0, 1440.0, 900.0, "top-right");
        assert_eq!(y, BUBBLE_MARGIN);
        assert!(x > 0.0);

        let (x, y) = bubble_origin(0.0, 0.0, 1440.0, 900.0, "bottom-left");
        assert_eq!(x, BUBBLE_MARGIN);
        assert!(y > BUBBLE_MARGIN);
    }

    #[test]
    fn logical_work_area_divides_by_scale() {
        assert_eq!(
            logical_work_area(100, 200, 2000, 1000, 2.0),
            (50.0, 100.0, 1000.0, 500.0)
        );
        assert_eq!(logical_work_area(8, 4, 16, 8, 0.0), (8.0, 4.0, 16.0, 8.0));
    }
}
