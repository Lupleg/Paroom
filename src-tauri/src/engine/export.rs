use std::collections::HashMap;
use std::path::{Path, PathBuf};

use crate::engine::edit::{
    find_font_named, probe_media, run_ffmpeg, PreparedText,
};
use crate::engine::lut::resolve_lut;
use crate::engine::project::{
    even, timeline_duration_ms, validate_project, Clip, Keyframe, StudioProject, Track,
};
use crate::engine::segment::ensure_cutout;
use crate::engine::text_raster::render_text_png;
use crate::errors::AppError;

pub fn export_project(
    project: &StudioProject,
    output: &Path,
    work_dir: &Path,
) -> Result<(), AppError> {
    validate_project(project)?;
    std::fs::create_dir_all(work_dir)?;
    let duration_ms = timeline_duration_ms(project);
    let width = even(project.export.width.clamp(320, 3840));
    let height = even(project.export.height.clamp(320, 3840));
    let fps = project.export.fps;
    let lut = match project.lut.as_deref() {
        Some(name) => resolve_lut(name, work_dir)?,
        None => None,
    };

    let mut sources: Vec<PathBuf> = Vec::new();
    let mut source_index: HashMap<String, usize> = HashMap::new();
    let mut prepared_clips = Vec::new();

    for clip in &project.clips {
        let track = track_by_id(project, &clip.track_id)?;
        let mut path = PathBuf::from(&clip.source_path);
        if !path.is_file() {
            return Err(AppError::Message(
                "A clip's media file is no longer on this computer.".into(),
            ));
        }
        if clip.remove_background {
            path = ensure_cutout(&path, work_dir)?;
        }
        let key = path.to_string_lossy().into_owned();
        let index = if let Some(index) = source_index.get(&key) {
            *index
        } else {
            let index = sources.len();
            sources.push(path.clone());
            source_index.insert(key, index);
            index
        };
        let probe = probe_media(&path)?;
        prepared_clips.push((clip, track, index, probe.has_audio, probe.has_video));
    }

    let mut overlays = Vec::new();
    for title in &project.titles {
        overlays.push(render_overlay(
            work_dir,
            overlays.len(),
            &title.text,
            title.x,
            title.y,
            title.font_size,
            &title.color,
            title.start_ms,
            title.end_ms,
            title.shadow,
            title.background,
            &title.background_color,
            &title.font_family,
        )?);
    }
    for caption in &project.captions {
        overlays.push(render_overlay(
            work_dir,
            overlays.len(),
            &caption.text,
            0.5,
            0.88,
            34,
            "#ffffff",
            caption.start_ms,
            caption.end_ms,
            true,
            true,
            "#000000",
            "Arial",
        )?);
    }

    let mut args = vec!["-y".into()];
    for source in &sources {
        args.push("-i".into());
        args.push(source.to_string_lossy().into_owned());
    }
    for overlay in &overlays {
        args.push("-loop".into());
        args.push("1".into());
        args.push("-i".into());
        args.push(overlay.path.to_string_lossy().into_owned());
    }

    let mut graph = String::new();
    graph.push_str(&format!(
        "color=c=black:s={width}x{height}:d={:.3}:r={fps}[base];",
        duration_ms as f64 / 1000.0
    ));

    let mut current = "base".to_string();
    let mut video_i = 0usize;
    for (clip, track, input, _has_audio, has_video) in &prepared_clips {
        if !has_video || track.kind == "audio" || track.muted {
            continue;
        }
        let label = format!("v{video_i}");
        graph.push_str(&clip_video_chain(
            project,
            clip,
            *input,
            &label,
            width,
            height,
            lut.as_deref(),
        ));
        let next = format!("b{video_i}");
        let start = clip.timeline_start_ms as f64 / 1000.0;
        let end = clip.timeline_end_ms() as f64 / 1000.0;
        let (mut x_expr, y_expr) = overlay_position(clip, start);
        if let Some(transition) = &clip.transition {
            if transition.kind == "wipe" {
                let duration = (transition.duration_ms.clamp(80, 2_000) as f64) / 1000.0;
                x_expr = format!(
                    "if(lt(t,{:.3}),W-(W+w)*((t-{start:.3})/{duration:.3}),{x_expr})",
                    start + duration
                );
            }
        }
        graph.push_str(&format!(
            "[{current}][{label}]overlay=x='{x_expr}':y='{y_expr}':enable='between(t,{start:.3},{end:.3})':eof_action=pass[{next}];"
        ));
        current = next;
        video_i += 1;
    }

    let overlay_base = sources.len();
    for (index, overlay) in overlays.iter().enumerate() {
        let next = format!("t{index}");
        let start = overlay.start_ms as f64 / 1000.0;
        let end = overlay.end_ms as f64 / 1000.0;
        graph.push_str(&format!(
            "[{current}][{}:v]overlay=x=(W*{})-(w/2):y=(H*{})-(h/2):enable='between(t,{start:.3},{end:.3})':eof_action=repeat[{next}];",
            overlay_base + index,
            overlay.x,
            overlay.y
        ));
        current = next;
    }
    graph.push_str(&format!("[{current}]format=yuv420p[vout];"));

    let mut audio_labels = Vec::new();
    let mut voice_labels = Vec::new();
    let mut music_labels = Vec::new();
    let mut audio_i = 0usize;
    for (clip, track, input, has_audio, _) in &prepared_clips {
        if !has_audio || clip.muted || track.muted {
            continue;
        }
        let label = format!("a{audio_i}");
        graph.push_str(&clip_audio_chain(clip, *input, &label, project.mix.master_volume));
        if track.kind == "audio" && track.id == "a2" {
            music_labels.push(label.clone());
        } else {
            voice_labels.push(label.clone());
        }
        audio_labels.push(label);
        audio_i += 1;
    }

    let audio_out = mix_audio(
        &mut graph,
        &audio_labels,
        &voice_labels,
        &music_labels,
        project,
        duration_ms,
    );

    args.push("-filter_complex".into());
    args.push(graph.trim_end_matches(';').to_string());
    args.push("-map".into());
    args.push("[vout]".into());
    if let Some(label) = audio_out {
        args.push("-map".into());
        args.push(format!("[{label}]"));
        args.extend(["-c:a".into(), "aac".into(), "-b:a".into(), "160k".into()]);
    } else {
        args.push("-an".into());
    }

    let codec = if project.export.codec == "h265" {
        "libx265"
    } else {
        "libx264"
    };
    args.extend([
        "-c:v".into(),
        codec.into(),
        "-preset".into(),
        "veryfast".into(),
        "-b:v".into(),
        format!("{}k", project.export.bitrate_kbps.clamp(1_000, 80_000)),
        "-r".into(),
        fps.to_string(),
        "-pix_fmt".into(),
        "yuv420p".into(),
        "-movflags".into(),
        "+faststart".into(),
        "-t".into(),
        format!("{:.3}", duration_ms as f64 / 1000.0),
        output.to_string_lossy().into_owned(),
    ]);
    run_ffmpeg(&args)
}

struct OverlayFile {
    path: PathBuf,
    x: f64,
    y: f64,
    start_ms: i64,
    end_ms: i64,
}

fn render_overlay(
    work_dir: &Path,
    index: usize,
    text: &str,
    x: f64,
    y: f64,
    font_size: i64,
    color: &str,
    start_ms: i64,
    end_ms: i64,
    shadow: bool,
    background: bool,
    background_color: &str,
    font_family: &str,
) -> Result<OverlayFile, AppError> {
    let font = find_font_named(Some(font_family)).or_else(|| find_font_named(None)).ok_or_else(|| {
        AppError::Message("Paroom could not find a font for titles.".into())
    })?;
    let path = work_dir.join(format!("overlay-{index}.png"));
    render_text_png(
        &PreparedText {
            text: text.into(),
            x,
            y,
            font_size: font_size.clamp(16, 96),
            color: color.into(),
            start_ms,
            end_ms,
            shadow,
            background,
            background_color: background_color.into(),
        },
        &font,
        &path,
    )?;
    Ok(OverlayFile {
        path,
        x,
        y,
        start_ms,
        end_ms,
    })
}

fn track_by_id<'a>(project: &'a StudioProject, id: &str) -> Result<&'a Track, AppError> {
    project
        .tracks
        .iter()
        .find(|track| track.id == id)
        .ok_or_else(|| AppError::InvalidInput("A clip is placed on an unknown track.".into()))
}

fn clip_video_chain(
    project: &StudioProject,
    clip: &Clip,
    input: usize,
    label: &str,
    canvas_w: i64,
    canvas_h: i64,
    lut: Option<&Path>,
) -> String {
    let start = clip.source_in_ms as f64 / 1000.0;
    let end = clip.source_out_ms as f64 / 1000.0;
    let mut filters = vec![
        format!("trim=start={start:.3}:end={end:.3}"),
        "setpts=PTS-STARTPTS".into(),
    ];
    if clip.reverse {
        filters.push("reverse".into());
        filters.push("setpts=PTS-STARTPTS".into());
    }
    if (clip.speed - 1.0).abs() > 0.001 {
        filters.push(format!("setpts=PTS/{:.4}", clip.speed));
    }
    if let Some(crop) = &clip.crop {
        filters.push(format!(
            "crop=iw*{}:ih*{}:iw*{}:ih*{}",
            crop.width.clamp(0.05, 1.0),
            crop.height.clamp(0.05, 1.0),
            crop.x.clamp(0.0, 1.0),
            crop.y.clamp(0.0, 1.0)
        ));
    }
    let focus_x = project.focus_x.clamp(0.0, 1.0);
    let focus_y = project.focus_y.clamp(0.0, 1.0);
    filters.push(format!(
        "scale={canvas_w}:{canvas_h}:force_original_aspect_ratio=increase"
    ));
    filters.push(format!(
        "crop={canvas_w}:{canvas_h}:(iw-{canvas_w})*{focus_x}:(ih-{canvas_h})*{focus_y}"
    ));
    let exposure = project.color.exposure.clamp(-1.0, 1.0);
    let contrast = project.color.contrast.clamp(0.4, 2.0);
    let saturation = project.color.saturation.clamp(0.0, 2.5);
    filters.push(format!(
        "eq=brightness={exposure:.3}:contrast={contrast:.3}:saturation={saturation:.3}"
    ));
    if project.color.temperature.abs() > 0.01 {
        let kelvin = (6500.0 + project.color.temperature.clamp(-1.0, 1.0) * 2500.0).round();
        filters.push(format!("colortemperature=temperature={kelvin}"));
    }
    if let Some(lut) = lut {
        filters.push(format!("lut3d=file='{}'", escape_filter_path(lut)));
    }
    if let Some(chroma) = &clip.chroma {
        let color = chroma.color.trim_start_matches('#');
        filters.push(format!(
            "chromakey=0x{color}:{:.3}:{:.3}",
            chroma.similarity.clamp(0.01, 1.0),
            chroma.blend.clamp(0.0, 1.0)
        ));
        filters.push("format=yuva420p".into());
    }
    let scale = clip_scale_expr(clip);
    if clip.keyframes.is_empty() {
        if (clip.transform.scale - 1.0).abs() > 0.001 {
            filters.push(format!(
                "scale=iw*{:.3}:ih*{:.3}",
                clip.transform.scale.clamp(0.1, 4.0),
                clip.transform.scale.clamp(0.1, 4.0)
            ));
        }
        if clip.transform.rotation.abs() > 0.05 {
            filters.push(format!(
                "rotate={:.4}:c=none:ow=rotw({:.4}):oh=roth({:.4})",
                clip.transform.rotation.to_radians(),
                clip.transform.rotation.to_radians(),
                clip.transform.rotation.to_radians()
            ));
        }
        if clip.transform.opacity < 0.999 {
            filters.push("format=rgba".into());
            filters.push(format!(
                "colorchannelmixer=aa={:.3}",
                clip.transform.opacity.clamp(0.0, 1.0)
            ));
        }
    } else {
        filters.push(format!("scale=w='iw*({scale})':h='ih*({scale})':eval=frame"));
        let rotate = keyframe_expr(clip, start_of_clip(clip), |frame| frame.rotation.to_radians(), clip.transform.rotation.to_radians());
        filters.push(format!("rotate=a='{rotate}':c=none:ow=iw:oh=ih"));
        let opacity = keyframe_expr(clip, start_of_clip(clip), |frame| frame.opacity, clip.transform.opacity);
        filters.push("format=rgba".into());
        filters.push(format!("colorchannelmixer=aa='{opacity}'"));
    }
    if let Some(transition) = &clip.transition {
        let duration = (transition.duration_ms.clamp(80, 2_000) as f64) / 1000.0;
        filters.push("format=yuva420p".into());
        if transition.kind == "dissolve" || transition.kind == "fade" {
            filters.push(format!("fade=t=in:st=0:d={duration:.3}:alpha=1"));
        }
    }
    format!("[{input}:v]{}[{label}];", filters.join(","))
}

fn clip_audio_chain(clip: &Clip, input: usize, label: &str, master: f64) -> String {
    let start = clip.source_in_ms as f64 / 1000.0;
    let end = clip.source_out_ms as f64 / 1000.0;
    let mut filters = vec![
        format!("atrim=start={start:.3}:end={end:.3}"),
        "asetpts=PTS-STARTPTS".into(),
    ];
    if clip.reverse {
        filters.push("areverse".into());
        filters.push("asetpts=PTS-STARTPTS".into());
    }
    filters.extend(atempo_filters(clip.speed));
    if clip.noise_reduction {
        filters.push("highpass=f=80".into());
        filters.push("afftdn=nr=12:nf=-25".into());
    }
    let volume = (clip.volume * master).clamp(0.0, 2.0);
    filters.push(format!("volume={volume:.3}"));
    if clip.fade_in_ms > 0 {
        filters.push(format!(
            "afade=t=in:st=0:d={:.3}",
            clip.fade_in_ms as f64 / 1000.0
        ));
    }
    if clip.fade_out_ms > 0 {
        let duration = clip.timeline_duration_ms();
        let fade = clip.fade_out_ms.min(duration);
        let fade_start = (duration - fade).max(0) as f64 / 1000.0;
        filters.push(format!(
            "afade=t=out:st={fade_start:.3}:d={:.3}",
            fade as f64 / 1000.0
        ));
    }
    let delay = clip.timeline_start_ms.max(0);
    filters.push(format!("adelay={delay}|{delay}"));
    format!("[{input}:a]{}[{label}];", filters.join(","))
}

fn mix_audio(
    graph: &mut String,
    all: &[String],
    voice: &[String],
    music: &[String],
    project: &StudioProject,
    duration_ms: i64,
) -> Option<String> {
    if all.is_empty() {
        return None;
    }
    if project.mix.ducking && !voice.is_empty() && !music.is_empty() {
        let voice_label = mix_group(graph, voice, "voice");
        let music_label = mix_group(graph, music, "music");
        let amount = project.mix.duck_amount.clamp(0.05, 1.0);
        graph.push_str(&format!("[{voice_label}]asplit=2[voicekeep][voicesc];"));
        graph.push_str(&format!(
            "[{music_label}][voicesc]sidechaincompress=threshold=0.05:ratio=8:level_sc={:.3}[ducked];",
            1.0 / amount
        ));
        graph.push_str(&format!(
            "[voicekeep][ducked]amix=inputs=2:duration=longest:dropout_transition=0,atrim=0:{:.3}[aout];",
            duration_ms as f64 / 1000.0
        ));
        return Some("aout".into());
    }
    if all.len() == 1 {
        graph.push_str(&format!(
            "[{}]atrim=0:{:.3}[aout];",
            all[0],
            duration_ms as f64 / 1000.0
        ));
        return Some("aout".into());
    }
    let inputs = all.iter().map(|label| format!("[{label}]")).collect::<String>();
    graph.push_str(&format!(
        "{inputs}amix=inputs={}:duration=longest:dropout_transition=0,atrim=0:{:.3}[aout];",
        all.len(),
        duration_ms as f64 / 1000.0
    ));
    Some("aout".into())
}

fn mix_group(graph: &mut String, labels: &[String], name: &str) -> String {
    if labels.len() == 1 {
        return labels[0].clone();
    }
    let inputs = labels.iter().map(|label| format!("[{label}]")).collect::<String>();
    graph.push_str(&format!(
        "{inputs}amix=inputs={}:duration=longest:dropout_transition=0[{name}];",
        labels.len()
    ));
    name.into()
}

fn atempo_filters(speed: f64) -> Vec<String> {
    let mut remaining = speed.clamp(0.25, 4.0);
    let mut filters = Vec::new();
    while remaining > 2.0 + 0.001 {
        filters.push("atempo=2.0".into());
        remaining /= 2.0;
    }
    while remaining < 0.5 - 0.001 {
        filters.push("atempo=0.5".into());
        remaining /= 0.5;
    }
    if (remaining - 1.0).abs() > 0.001 {
        filters.push(format!("atempo={remaining:.4}"));
    }
    filters
}

fn overlay_position(clip: &Clip, start: f64) -> (String, String) {
    if clip.keyframes.is_empty() {
        (
            format!("(W*{})-(w/2)", clip.transform.x.clamp(0.0, 1.0)),
            format!("(H*{})-(h/2)", clip.transform.y.clamp(0.0, 1.0)),
        )
    } else {
        (
            format!(
                "(W*({}))-(w/2)",
                keyframe_expr(clip, start, |frame| frame.x, clip.transform.x)
            ),
            format!(
                "(H*({}))-(h/2)",
                keyframe_expr(clip, start, |frame| frame.y, clip.transform.y)
            ),
        )
    }
}

fn clip_scale_expr(clip: &Clip) -> String {
    if clip.keyframes.is_empty() {
        format!("{:.3}", clip.transform.scale.clamp(0.1, 4.0))
    } else {
        keyframe_expr(
            clip,
            start_of_clip(clip),
            |frame| frame.scale,
            clip.transform.scale,
        )
    }
}

fn start_of_clip(clip: &Clip) -> f64 {
    clip.timeline_start_ms as f64 / 1000.0
}

fn keyframe_expr(
    clip: &Clip,
    start: f64,
    value: impl Fn(&Keyframe) -> f64,
    fallback: f64,
) -> String {
    let mut frames = clip.keyframes.clone();
    frames.sort_by_key(|frame| frame.time_ms);
    if frames.is_empty() {
        return format!("{fallback:.4}");
    }
    let mut expr = format!("{:.4}", value(frames.last().unwrap()));
    for pair in frames.windows(2).rev() {
        let left = &pair[0];
        let right = &pair[1];
        let t0 = start + left.time_ms as f64 / 1000.0;
        let t1 = start + right.time_ms as f64 / 1000.0;
        let v0 = value(left);
        let v1 = value(right);
        let span = (t1 - t0).max(0.001);
        expr = format!(
            "if(lt(t,{t1:.3}),{v0:.4}+({v1:.4}-{v0:.4})*(t-{t0:.3})/{span:.3},{expr})"
        );
    }
    let first_t = start + frames[0].time_ms as f64 / 1000.0;
    format!(
        "if(lt(t,{first_t:.3}),{:.4},{expr})",
        value(&frames[0])
    )
}

fn escape_filter_path(path: &Path) -> String {
    path.to_string_lossy()
        .replace('\\', "\\\\")
        .replace(':', "\\:")
        .replace('\'', "\\'")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::engine::edit::find_tool;
    use crate::engine::project::default_project;

    #[test]
    fn atempo_chains_cover_slow_and_fast_speeds() {
        assert_eq!(atempo_filters(1.0), Vec::<String>::new());
        assert_eq!(atempo_filters(0.25), vec!["atempo=0.5", "atempo=0.5000"]);
        assert!(atempo_filters(4.0).iter().any(|item| item.contains("atempo=2")));
    }

    #[test]
    fn exports_a_timeline_when_ffmpeg_is_available() {
        if find_tool("ffmpeg").is_none() {
            return;
        }
        let dir = std::env::temp_dir().join(format!("paroom-timeline-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let input = dir.join("source.mp4");
        let output = dir.join("out.mp4");
        let generated = std::process::Command::new(find_tool("ffmpeg").unwrap())
            .args([
                "-y",
                "-f",
                "lavfi",
                "-i",
                "testsrc=size=640x360:rate=30:duration=2",
                "-f",
                "lavfi",
                "-i",
                "sine=frequency=440:duration=2",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-shortest",
            ])
            .arg(&input)
            .output()
            .unwrap();
        assert!(generated.status.success());
        let probe = probe_media(&input).unwrap();
        let mut project = default_project("rec-test", "Timeline", input.to_str().unwrap(), &probe);
        project.clips[0].source_out_ms = 1_500;
        project.clips[0].speed = 1.0;
        project.clips[0].fade_in_ms = 120;
        project.export.width = 640;
        project.export.height = 360;
        project.export.fps = 30;
        project.titles.push(crate::engine::project::Title {
            id: "title-1".into(),
            text: "Studios".into(),
            x: 0.5,
            y: 0.8,
            font_size: 28,
            color: "#ffffff".into(),
            font_family: "Arial".into(),
            shadow: true,
            background: false,
            background_color: "#000000".into(),
            start_ms: 0,
            end_ms: 1_200,
            motion: "none".into(),
        });
        export_project(&project, &output, &dir.join("work")).unwrap();
        let exported = probe_media(&output).unwrap();
        assert!(exported.duration_ms >= 1_200 && exported.duration_ms <= 1_800);
        assert_eq!(exported.width, 640);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
