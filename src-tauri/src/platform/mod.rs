#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "windows")]
mod windows;

pub fn operating_system() -> &'static str {
    if cfg!(target_os = "macos") {
        "macos"
    } else if cfg!(target_os = "windows") {
        "windows"
    } else {
        "unsupported"
    }
}

pub fn architecture() -> &'static str {
    std::env::consts::ARCH
}

pub fn capture_backend() -> &'static str {
    #[cfg(target_os = "macos")]
    {
        macos::CAPTURE_API
    }
    #[cfg(target_os = "windows")]
    {
        windows::CAPTURE_API
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        "unsupported"
    }
}

pub fn audio_backend() -> &'static str {
    #[cfg(target_os = "macos")]
    {
        macos::AUDIO_API
    }
    #[cfg(target_os = "windows")]
    {
        windows::AUDIO_API
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        "unsupported"
    }
}

pub fn camera_backend() -> &'static str {
    #[cfg(target_os = "macos")]
    {
        macos::CAMERA_API
    }
    #[cfg(target_os = "windows")]
    {
        windows::CAMERA_API
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        "unsupported"
    }
}

pub fn encoder_backend() -> &'static str {
    #[cfg(target_os = "macos")]
    {
        macos::ENCODER_API
    }
    #[cfg(target_os = "windows")]
    {
        windows::ENCODER_API
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        "unsupported"
    }
}
