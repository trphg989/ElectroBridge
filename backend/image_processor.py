
import cv2
import numpy as np


def process_image(image_bytes):
    image_array = np.frombuffer(
        image_bytes,
        dtype=np.uint8
    )

    image = cv2.imdecode(
        image_array,
        cv2.IMREAD_COLOR
    )

    if image is None:
        raise ValueError("Invalid image")

    # Convert to grayscale
    gray = cv2.cvtColor(
        image,
        cv2.COLOR_BGR2GRAY
    )

    # Estimate image sharpness
    blur_score = float(
        cv2.Laplacian(
            gray,
            cv2.CV_64F
        ).var()
    )

    brightness = float(np.mean(gray))

    # Improve local contrast
    clahe = cv2.createCLAHE(
        clipLimit=2.0,
        tileGridSize=(8, 8)
    )

    enhanced = clahe.apply(gray)

    # Reduce noise
    enhanced = cv2.fastNlMeansDenoising(
        enhanced,
        None,
        5,
        7,
        21
    )

    # Sharpen image
    blurred = cv2.GaussianBlur(
        enhanced,
        (0, 0),
        1.0
    )

    sharpened = cv2.addWeighted(
        enhanced,
        1.5,
        blurred,
        -0.5,
        0
    )

    # Upscale small images
    height, width = sharpened.shape

    if max(height, width) < 1200:
        scale = min(
            2.0,
            1200 / max(height, width)
        )

        sharpened = cv2.resize(
            sharpened,
            None,
            fx=scale,
            fy=scale,
            interpolation=cv2.INTER_CUBIC
        )

    success, encoded = cv2.imencode(
        ".png",
        sharpened
    )

    if not success:
        raise ValueError("Image processing failed")

    return {
        "enhanced_image": encoded.tobytes(),
        "blur_score": blur_score,
        "brightness": brightness,
        "possibly_blurry": blur_score < 100
    }
