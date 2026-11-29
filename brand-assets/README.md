# PenguinCut Profile Images

Three 800×800 PNGs for social profile uploads. `avatar-preview.png` lets you compare light background, dark background, and 48px size at a glance.

| File | Composition | Use |
| --- | --- | --- |
| `avatar-dark-800.png` | Navy (#0f172a) background + white penguin | **For profile uploads (recommended)** |
| `avatar-light-800.png` | White background + navy penguin | Documents/slides with light backgrounds, light-only profiles |
| `avatar-transparent-800.png` | Transparent background + navy penguin | For web/video compositing. **Do not upload as a profile picture** |
| `avatar-preview.png` | Comparison sheet of the three | For review only (do not upload) |

## Uploading

YouTube Studio → Customization → Branding → Picture.

- 800×800 PNG, 4MB or less (currently 26KB)
- Profiles are cropped to a circle, so the logo is centered with empty margins. The logo's outermost radius is 282px, leaving 118px of room inside the 400px frame radius.
- Use the same file as-is for X (400×400), LinkedIn (400×400), GitHub (460×460), and Google accounts (400×400). The platforms scale it down themselves.

## Why not use the transparent PNG

1. Platforms **flatten the alpha channel of uploaded images to white or black**. Which one depends on the platform, theme, and when it is re-encoded.
2. The transparent pixels in `avatar-transparent-800.png` are RGB(0,0,0). When flattened onto black, the navy logo blends into the background and **the logo disappears**. The transparent cell at the bottom of `avatar-preview.png` shows that state.
3. Combined with the circular crop, the background edge disappears and only the logo appears to float.

Use `avatar-transparent-800.png` only for sites, videos, or business cards where you pick the background yourself.

## How they were made

The penguin mark from `reportist-video/public/icon-512x512.png` was placed in the center of an 800×800 frame at 52% of its width, and only the background was changed to navy, white, or transparent to make the three versions. The original logo is `reportist-video/public/penguin-logo.svg`.
