import React, { useEffect, useRef, useState } from "react";
import "../Styles/GoldDetails.css"; // ADD THIS (style below)

const CameraModal = ({ isOpen, onClose, onCapture }) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [facingMode, setFacingMode] = useState("environment");

  useEffect(() => {
    if (isOpen) startCamera();
    return stopCamera;
  }, [isOpen, facingMode]);

  const startCamera = async () => {
    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode },
        audio: false,
      });
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
    } catch (err) {
      toast.error("Camera permission needed");
    }
  };

  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      videoRef.current.srcObject.getTracks().forEach((t) => t.stop());
    }
  };

  const capture = () => {
    const vid = videoRef.current;
    const canvas = canvasRef.current;

    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;

    const ctx = canvas.getContext("2d");
    ctx.drawImage(vid, 0, 0);

    canvas.toBlob((blob) => {
      const file = new File([blob], `gold_${Date.now()}.jpg`, {
        type: "image/jpeg",
      });
      onCapture(file);
      stopCamera();
    });
  };

  if (!isOpen) return null;

  return (
    <div className="cam-overlay">
      <div className="cam-box">
        <div className="cam-space" />
        <video ref={videoRef} className="cam-video" />

        <div className="cam-btn-row">
          <button
            className="cam-switch"
            onClick={() =>
              setFacingMode((p) =>
                p === "environment" ? "user" : "environment",
              )
            }
          >
            Switch
          </button>

          <button className="cam-capture" onClick={capture}>
            ●
          </button>

          <button className="cam-close" onClick={onClose}>
            ✕
          </button>
        </div>

        <canvas ref={canvasRef} style={{ display: "none" }} />
      </div>
    </div>
  );
};

export default CameraModal;
