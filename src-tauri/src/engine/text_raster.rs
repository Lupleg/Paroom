use std::fs::File;
use std::io::BufWriter;
use std::path::Path;

use fontdue::{Font, FontSettings};

use crate::engine::edit::PreparedText;
use crate::errors::AppError;

const OUTLINE: i32 = 2;
const PAD: i32 = 6;

pub fn render_text_png(overlay: &PreparedText, font_path: &Path, output: &Path) -> Result<(), AppError> {
    let bytes = std::fs::read(font_path).map_err(|error| {
        AppError::Message(format!("Paroom could not read the overlay font. {error}"))
    })?;
    let font = Font::from_bytes(bytes, FontSettings::default()).map_err(|_| {
        AppError::Message("Paroom could not load a font for text overlays.".into())
    })?;
    let size = overlay.font_size as f32;
    let mut glyphs = Vec::new();
    let mut pen_x = 0.0f32;
    let mut min_x = i32::MAX;
    let mut min_y = i32::MAX;
    let mut max_x = i32::MIN;
    let mut max_y = i32::MIN;

    for ch in overlay.text.chars() {
        let (metrics, bitmap) = font.rasterize(ch, size);
        let x = pen_x.round() as i32 + metrics.xmin;
        let y = -metrics.ymin - metrics.height as i32;
        min_x = min_x.min(x);
        min_y = min_y.min(y);
        max_x = max_x.max(x + metrics.width as i32);
        max_y = max_y.max(y + metrics.height as i32);
        glyphs.push((x, y, metrics.width, metrics.height, bitmap));
        pen_x += metrics.advance_width;
    }

    if glyphs.is_empty() || min_x == i32::MAX {
        return Err(AppError::InvalidInput("Text overlays cannot be empty.".into()));
    }

    let width = (max_x - min_x + PAD * 2).max(1) as u32;
    let height = (max_y - min_y + PAD * 2).max(1) as u32;
    let mut pixels = vec![0u8; (width * height * 4) as usize];
    let (red, green, blue) = parse_color(&overlay.color)?;
    if overlay.background {
        let (bg_r, bg_g, bg_b) = parse_color(&overlay.background_color).unwrap_or((0, 0, 0));
        for pixel in pixels.chunks_exact_mut(4) {
            pixel[0] = bg_r;
            pixel[1] = bg_g;
            pixel[2] = bg_b;
            pixel[3] = 200;
        }
    }

    if overlay.shadow {
        for (glyph_x, glyph_y, glyph_w, glyph_h, bitmap) in &glyphs {
            stamp(
                &mut pixels,
                width,
                height,
                glyph_x - min_x + PAD + 2,
                glyph_y - min_y + PAD + 2,
                *glyph_w,
                *glyph_h,
                bitmap,
                0,
                0,
                0,
                160,
                OUTLINE,
            );
        }
    }
    for (glyph_x, glyph_y, glyph_w, glyph_h, bitmap) in &glyphs {
        stamp(
            &mut pixels,
            width,
            height,
            glyph_x - min_x + PAD,
            glyph_y - min_y + PAD,
            *glyph_w,
            *glyph_h,
            bitmap,
            red,
            green,
            blue,
            255,
            0,
        );
    }

    let file = File::create(output).map_err(|error| {
        AppError::Message(format!("Could not write a text overlay. {error}"))
    })?;
    let mut encoder = png::Encoder::new(BufWriter::new(file), width, height);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    let mut writer = encoder
        .write_header()
        .map_err(|error| AppError::Message(format!("Could not write a text overlay. {error}")))?;
    writer
        .write_image_data(&pixels)
        .map_err(|error| AppError::Message(format!("Could not write a text overlay. {error}")))?;
    Ok(())
}

fn stamp(
    pixels: &mut [u8],
    width: u32,
    height: u32,
    origin_x: i32,
    origin_y: i32,
    glyph_w: usize,
    glyph_h: usize,
    bitmap: &[u8],
    red: u8,
    green: u8,
    blue: u8,
    alpha_scale: u8,
    spread: i32,
) {
    for row in 0..glyph_h {
        for col in 0..glyph_w {
            let coverage = bitmap[row * glyph_w + col];
            if coverage == 0 {
                continue;
            }
            for dy in -spread..=spread {
                for dx in -spread..=spread {
                    if spread > 0 && dx * dx + dy * dy > spread * spread {
                        continue;
                    }
                    blend(
                        pixels,
                        width,
                        height,
                        origin_x + col as i32 + dx,
                        origin_y + row as i32 + dy,
                        red,
                        green,
                        blue,
                        ((coverage as u16 * alpha_scale as u16) / 255) as u8,
                    );
                }
            }
        }
    }
}

fn blend(
    pixels: &mut [u8],
    width: u32,
    height: u32,
    x: i32,
    y: i32,
    red: u8,
    green: u8,
    blue: u8,
    alpha: u8,
) {
    if x < 0 || y < 0 || x >= width as i32 || y >= height as i32 || alpha == 0 {
        return;
    }
    let index = ((y as u32 * width + x as u32) * 4) as usize;
    let src_a = alpha as f32 / 255.0;
    let dst_a = pixels[index + 3] as f32 / 255.0;
    let out_a = src_a + dst_a * (1.0 - src_a);
    if out_a <= 0.0 {
        return;
    }
    for (channel, value) in [red, green, blue].into_iter().enumerate() {
        let dst = pixels[index + channel] as f32 / 255.0;
        let src = value as f32 / 255.0;
        let out = (src * src_a + dst * dst_a * (1.0 - src_a)) / out_a;
        pixels[index + channel] = (out * 255.0).round() as u8;
    }
    pixels[index + 3] = (out_a * 255.0).round() as u8;
}

fn parse_color(value: &str) -> Result<(u8, u8, u8), AppError> {
    let hex = value.trim().trim_start_matches('#');
    if hex.len() != 6 {
        return Err(AppError::InvalidInput(
            "Text color must be a hex value such as #ffffff.".into(),
        ));
    }
    let red = u8::from_str_radix(&hex[0..2], 16)
        .map_err(|_| AppError::InvalidInput("Text color must be a hex value such as #ffffff.".into()))?;
    let green = u8::from_str_radix(&hex[2..4], 16)
        .map_err(|_| AppError::InvalidInput("Text color must be a hex value such as #ffffff.".into()))?;
    let blue = u8::from_str_radix(&hex[4..6], 16)
        .map_err(|_| AppError::InvalidInput("Text color must be a hex value such as #ffffff.".into()))?;
    Ok((red, green, blue))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::engine::edit::find_font;

    #[test]
    fn renders_a_visible_png_when_a_font_exists() {
        let Some(font) = find_font() else {
            return;
        };
        let dir = std::env::temp_dir().join(format!("paroom-text-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let output = dir.join("title.png");
        render_text_png(
            &PreparedText {
                text: "Studio".into(),
                x: 0.5,
                y: 0.8,
                font_size: 36,
                color: "#ffffff".into(),
                start_ms: 0,
                end_ms: 1_000,
                shadow: true,
                background: true,
                background_color: "#000000".into(),
            },
            &font,
            &output,
        )
        .unwrap();
        let bytes = std::fs::read(&output).unwrap();
        assert!(bytes.starts_with(&[137, 80, 78, 71]));
        assert!(bytes.len() > 80);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
