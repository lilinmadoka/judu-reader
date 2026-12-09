"""Bake the reader's wired-glass artwork. Requires NumPy, SciPy and Pillow."""

from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom
from scipy.spatial import cKDTree


def build_texture(destination):
    width, height = 1400, 900
    rng = np.random.default_rng(36821)
    y, x = np.mgrid[:height, :width].astype(np.float32)

    def noise(rows, columns):
        coarse = rng.random((rows, columns), dtype=np.float32)
        return zoom(coarse, (height / rows, width / columns), order=3) - 0.5

    def pressed_height(scale):
        cell_y, cell_x = np.mgrid[-1:height // scale + 3, -1:width // scale + 3]
        centers = np.column_stack((cell_x.ravel(), cell_y.ravel())) + rng.uniform(0.14, 0.86, (cell_x.size, 2))
        distances, _ = cKDTree(centers * scale).query(np.column_stack((x.ravel(), y.ravel())), k=2)
        near, far = distances.T.reshape(2, height, width).astype(np.float32) / scale
        seam = np.maximum(0, 0.24 - (far - near))
        smooth_distance = near - seam**2 / 0.96
        return np.exp(-2.8 * smooth_distance**2)

    relief = 2.6 * pressed_height(10) + 0.55 * pressed_height(4) + 1.3 * noise(96, 154)
    dy, dx = np.gradient(gaussian_filter(relief, 0.55))
    reflection = np.exp(-((dx + 0.20)**2 + (dy + 0.22)**2) * 9)
    glint = np.exp(-((dx + 0.34)**2 + (dy + 0.38)**2) * 22)

    cloud = noise(6, 9)
    fine_vapor = noise(26, 42)
    pane_x, pane_y = x / width, y / height
    oblique = pane_x + pane_y * 0.29
    window_glow = np.exp(-((oblique - 0.80) / 0.23)**2 - ((pane_y - 0.30) / 0.63)**2)
    window_bars = 1 - 0.19 * np.exp(-((oblique - 0.83) / 0.013)**2)
    floor_shadow = (pane_y * 0.82 + (1 - pane_x) * 0.26)**1.7
    frost = np.clip(0.23 + 0.21 * cloud + 0.07 * fine_vapor + 0.23 * window_glow, 0.13, 0.63)

    # Slight distortion and an offset shadow make the wire look embedded.
    warp = noise(112, 165) * 1.1
    grid_x, grid_y = x + y * 0.015 + warp, y - x * 0.010 - warp
    wire_period = 24
    def wire_distance(coords, offset=0):
        return np.abs((coords + offset + wire_period / 2) % wire_period - wire_period / 2)

    gx, gy = wire_distance(grid_x), wire_distance(grid_y)
    wire = np.exp(-np.minimum(gx, gy)**2 / 0.58)
    shadow = np.exp(-np.minimum(wire_distance(grid_x, -0.9), wire_distance(grid_y, -0.8))**2 / 1.5)
    mesh_light = (0.23 + 0.77 * window_glow) * (0.80 + 0.34 * fine_vapor)
    mesh_join = np.exp(-(gx**2 + gy**2) / 1.4)

    droplet = np.zeros((height, width), dtype=np.float32)
    for _ in range(68):
        cx, cy = rng.integers([5, 10], [width - 5, height - 15])
        radius = rng.uniform(0.9, 2.75)
        region = np.s_[cy-8:cy+10, cx-5:cx+6]
        u, v = (x[region] - cx) / radius, (y[region] - cy) / (radius * 1.48)
        ring = np.exp(-((u*u + v*v - 0.7)**2) * 4)
        droplet[region] += ring * np.clip(-u * 0.13 - v * 0.20, -0.30, 0.37)

    optic = (
        window_glow * window_bars * (0.16 + 0.085 * reflection + 0.12 * glint)
        - 0.29 * floor_shadow + 0.13 * cloud + 0.06 * fine_vapor
        - 0.07 * shadow + 0.22 * mesh_light * wire + 0.13 * mesh_light * mesh_join + droplet
    )
    rgb = np.stack((0.55 + optic, 0.64 + optic, 0.58 + optic * 0.93), axis=-1)
    alpha = frost + 0.09 * reflection + 0.14 * mesh_light * wire + 0.28 * np.abs(droplet)
    rgba = np.dstack((rgb, alpha))
    Image.fromarray(np.uint8(np.clip(rgba, 0, 1) * 255)).save(
        destination, format="WEBP", quality=78, alpha_quality=64, method=6
    )


if __name__ == "__main__":
    build_texture(Path(__file__).resolve().parents[1] / "prototype-glass-frost.webp")
