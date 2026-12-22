use std::path::{Path, PathBuf};

use crate::errors::AppError;

pub fn resolve_lut(name: &str, work_dir: &Path) -> Result<Option<PathBuf>, AppError> {
    let trimmed = name.trim();
    if trimmed.is_empty() || trimmed == "none" {
        return Ok(None);
    }
    if matches!(trimmed, "warm" | "cool" | "contrast" | "mono") {
        std::fs::create_dir_all(work_dir)?;
        let path = work_dir.join(format!("{trimmed}.cube"));
        std::fs::write(&path, builtin_cube(trimmed))?;
        return Ok(Some(path));
    }
    let path = PathBuf::from(trimmed);
    if path.is_file()
        && path
            .extension()
            .and_then(|item| item.to_str())
            .is_some_and(|ext| ext.eq_ignore_ascii_case("cube"))
    {
        return Ok(Some(path));
    }
    Err(AppError::InvalidInput(
        "Choose a built-in look or a .cube LUT file.".into(),
    ))
}

fn builtin_cube(name: &str) -> String {
    let size = 17;
    let mut out = format!("TITLE \"Paroom {name}\"\nLUT_3D_SIZE {size}\n");
    for b in 0..size {
        for g in 0..size {
            for r in 0..size {
                let rf = r as f64 / (size - 1) as f64;
                let gf = g as f64 / (size - 1) as f64;
                let bf = b as f64 / (size - 1) as f64;
                let (or, og, ob) = grade(name, rf, gf, bf);
                out.push_str(&format!("{or:.6} {og:.6} {ob:.6}\n"));
            }
        }
    }
    out
}

fn grade(name: &str, r: f64, g: f64, b: f64) -> (f64, f64, f64) {
    match name {
        "warm" => (clamp(r * 1.08 + 0.03), clamp(g * 1.02), clamp(b * 0.9)),
        "cool" => (clamp(r * 0.92), clamp(g * 1.01), clamp(b * 1.1 + 0.02)),
        "contrast" => (
            clamp((r - 0.5) * 1.25 + 0.5),
            clamp((g - 0.5) * 1.25 + 0.5),
            clamp((b - 0.5) * 1.25 + 0.5),
        ),
        "mono" => {
            let y = clamp(0.2126 * r + 0.7152 * g + 0.0722 * b);
            (y, y, y)
        }
        _ => (r, g, b),
    }
}

fn clamp(value: f64) -> f64 {
    value.clamp(0.0, 1.0)
}
