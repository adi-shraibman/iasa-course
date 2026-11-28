"""shape_tools.py: tools for the Shapes project.

These are TOOLS, not features: they clean an image and find its parts. What to compute from them is
up to you. Each function works on ONE image (a 32x32 array with values in [0, 1]) or on one mask
(a 32x32 array of True/False). To use one on all the images, loop:

    masks = [biggest_blob(ink_mask(smooth(im))) for im in X]

Import them in your notebook with:

    from shape_tools import *
"""
import numpy as np
from scipy import ndimage

__all__ = ["apply_filter", "KERNELS", "smooth", "ink_mask", "biggest_blob", "fill_holes", "thicken",
           "thin", "outline", "centre", "count_holes", "show"]


# ---------------------------------------------------------------- filters
def apply_filter(image, kernel):
    """Slide the kernel (a small array of weights) over the image. Each output pixel is the sum of
    weight x pixel over the window centred on that pixel. Outside the image counts as 0.
    The output has the same size as the image."""
    return ndimage.correlate(np.asarray(image, dtype=float), np.asarray(kernel, dtype=float),
                             mode="constant", cval=0.0)


KERNELS = {
    # the average of the 3x3 neighbourhood: blurs, and so removes pixel noise
    "blur": np.ones((3, 3)) / 9,
    # large where the image gets brighter from left to right (a vertical edge)
    "edge_left_right": np.array([[-1, 0, 1],
                                 [-2, 0, 2],
                                 [-1, 0, 1]]) / 4,
    # large where the image gets brighter from top to bottom (a horizontal edge)
    "edge_top_bottom": np.array([[-1, -2, -1],
                                 [ 0,  0,  0],
                                 [ 1,  2,  1]]) / 4,
}


def smooth(image, times=1):
    """Blur the image with the 3x3 average filter, `times` times (removes noise)."""
    out = np.asarray(image, dtype=float)
    for _ in range(times):
        out = apply_filter(out, KERNELS["blur"])
    return out


# ---------------------------------------------------------------- masks
def ink_mask(image, threshold="auto"):
    """True where there is ink: the pixel is brighter than the threshold.
    threshold="auto" chooses it for each image, halfway between the background (the median pixel) and
    the bright ink (the 98th percentile), because some shapes are much fainter than others.
    Or give a number, e.g. threshold=0.4."""
    image = np.asarray(image, dtype=float)
    if isinstance(threshold, str):
        threshold = (np.median(image) + np.quantile(image, 0.98)) / 2
    return image > threshold


def biggest_blob(mask):
    """Keep only the largest connected piece of ink: removes the stray specks."""
    regions, n = ndimage.label(mask)
    if n == 0:
        return np.zeros_like(mask, dtype=bool)
    sizes = ndimage.sum(np.ones_like(regions), regions, range(1, n + 1))
    return regions == (np.argmax(sizes) + 1)


def fill_holes(mask):
    """Fill the inside of every closed outline: an outlined shape becomes a filled one."""
    return ndimage.binary_fill_holes(mask)


def thicken(mask, steps=1):
    """Grow the ink by one pixel in every direction, `steps` times (closes small gaps)."""
    return ndimage.binary_dilation(mask, iterations=steps) if steps > 0 else np.asarray(mask, bool)


def thin(mask, steps=1):
    """Shrink the ink by one pixel from every side, `steps` times (removes thin bits)."""
    return ndimage.binary_erosion(mask, iterations=steps) if steps > 0 else np.asarray(mask, bool)


def outline(mask):
    """The edge pixels of the mask: ink pixels with at least one non-ink neighbour."""
    mask = np.asarray(mask, bool)
    return mask & ~ndimage.binary_erosion(mask)


def centre(mask):
    """The centre of the ink: (row, column), the mean position of the True pixels."""
    rows, cols = np.nonzero(mask)
    if len(rows) == 0:
        return 15.5, 15.5
    return rows.mean(), cols.mean()


def count_holes(mask):
    """Number of background regions completely surrounded by ink (as in notebook 02)."""
    regions, n = ndimage.label(~np.asarray(mask, bool))
    border = set(regions[0]) | set(regions[-1]) | set(regions[:, 0]) | set(regions[:, -1])
    return n - len(border - {0})


# ---------------------------------------------------------------- looking
def show(images, titles=None, cols=6, size=1.8):
    """Draw a few images or masks side by side (ink dark on white)."""
    import matplotlib.pyplot as plt
    images = list(images)
    rows = (len(images) + cols - 1) // cols
    fig, axes = plt.subplots(rows, cols, figsize=(cols * size, rows * size * 1.1), squeeze=False)
    for ax in axes.ravel():
        ax.axis("off")
    for k, (ax, im) in enumerate(zip(axes.ravel(), images)):
        im = np.asarray(im, dtype=float)
        lo, hi = (0, 1) if im.min() >= 0 else (-np.abs(im).max(), np.abs(im).max())
        ax.imshow(im, cmap="gray_r" if lo == 0 else "RdBu_r", vmin=lo, vmax=hi)
        if titles is not None:
            ax.set_title(titles[k], fontsize=8)
    plt.tight_layout()
    plt.show()
