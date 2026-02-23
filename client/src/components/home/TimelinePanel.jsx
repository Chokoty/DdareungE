import React, { useState, useRef, useEffect, useCallback } from "react";
import { Box, Slider, IconButton, Typography, Chip } from "@mui/material";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import PauseIcon from "@mui/icons-material/Pause";
import MyLocationIcon from "@mui/icons-material/MyLocation";

const TimelinePanel = ({ onTimeChange, isVisible = true }) => {
    // 슬라이더 범위: -12 ~ +3 (과거 12시간 ~ 미래 3시간)
    const [value, setValue] = useState(0); // 0 = 현재
    const [isPlaying, setIsPlaying] = useState(false);
    const [timeLabel, setTimeLabel] = useState("현재");
    const playIntervalRef = useRef(null);

    const formatTimeFromOffset = useCallback((offsetHours) => {
        const now = new Date();
        const target = new Date(now.getTime() + offsetHours * 60 * 60 * 1000);
        const hours = target.getHours().toString().padStart(2, "0");
        const minutes = target.getMinutes().toString().padStart(2, "0");
        return `${hours}:${minutes}`;
    }, []);

    const getISOFromOffset = useCallback((offsetHours) => {
        const now = new Date();
        const target = new Date(now.getTime() + offsetHours * 60 * 60 * 1000);
        return target.toISOString().slice(0, 19);
    }, []);

    const handleChange = useCallback(
        (event, newValue) => {
            setValue(newValue);

            if (newValue === 0) {
                setTimeLabel("현재");
                onTimeChange({ mode: "realtime" });
            } else if (newValue < 0) {
                const label = `${Math.abs(newValue)}시간 전 (${formatTimeFromOffset(newValue)})`;
                setTimeLabel(label);
                onTimeChange({
                    mode: "snapshot",
                    time: getISOFromOffset(newValue),
                    offsetHours: newValue,
                });
            } else {
                const label = `${newValue}시간 후 (${formatTimeFromOffset(newValue)}) 예측`;
                setTimeLabel(label);
                onTimeChange({
                    mode: "prediction",
                    hoursAhead: newValue,
                    offsetHours: newValue,
                });
            }
        },
        [onTimeChange, formatTimeFromOffset, getISOFromOffset]
    );

    const handlePlayPause = useCallback(() => {
        setIsPlaying((prev) => !prev);
    }, []);

    const handleReset = useCallback(() => {
        setValue(0);
        setIsPlaying(false);
        setTimeLabel("현재");
        onTimeChange({ mode: "realtime" });
    }, [onTimeChange]);

    // 자동 재생
    useEffect(() => {
        if (isPlaying) {
            playIntervalRef.current = setInterval(() => {
                setValue((prev) => {
                    const next = prev + 1;
                    if (next > 3) {
                        setIsPlaying(false);
                        return 3;
                    }
                    // 수동으로 handleChange 로직 실행
                    if (next === 0) {
                        setTimeLabel("현재");
                        onTimeChange({ mode: "realtime" });
                    } else if (next < 0) {
                        setTimeLabel(
                            `${Math.abs(next)}시간 전 (${formatTimeFromOffset(next)})`
                        );
                        onTimeChange({
                            mode: "snapshot",
                            time: getISOFromOffset(next),
                            offsetHours: next,
                        });
                    } else {
                        setTimeLabel(
                            `${next}시간 후 (${formatTimeFromOffset(next)}) 예측`
                        );
                        onTimeChange({
                            mode: "prediction",
                            hoursAhead: next,
                            offsetHours: next,
                        });
                    }
                    return next;
                });
            }, 2000);
        } else if (playIntervalRef.current) {
            clearInterval(playIntervalRef.current);
        }

        return () => {
            if (playIntervalRef.current) clearInterval(playIntervalRef.current);
        };
    }, [isPlaying, onTimeChange, formatTimeFromOffset, getISOFromOffset]);

    if (!isVisible) return null;

    const marks = [
        { value: -12, label: "-12h" },
        { value: -6, label: "-6h" },
        { value: 0, label: "현재" },
        { value: 1, label: "+1h" },
        { value: 2, label: "+2h" },
        { value: 3, label: "+3h" },
    ];

    const getSliderColor = () => {
        if (value === 0) return "#0d6efd";
        if (value < 0) return "#6c757d";
        return "#fd7e14";
    };

    return (
        <Box
            sx={{
                position: "fixed",
                bottom: 20,
                left: "50%",
                transform: "translateX(-50%)",
                zIndex: 1000,
                background: "rgba(255,255,255,0.95)",
                borderRadius: "12px",
                boxShadow: "0 4px 20px rgba(0,0,0,0.15)",
                padding: "12px 24px",
                width: "min(600px, 90vw)",
                backdropFilter: "blur(10px)",
            }}
        >
            {/* 시간 라벨 */}
            <Box
                sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    mb: 1,
                }}
            >
                <Typography
                    variant="body2"
                    sx={{ fontWeight: 600, color: "#333" }}
                >
                    타임라인
                </Typography>

                <Chip
                    label={timeLabel}
                    size="small"
                    sx={{
                        bgcolor:
                            value === 0
                                ? "#e3f2fd"
                                : value < 0
                                ? "#f5f5f5"
                                : "#fff3e0",
                        color:
                            value === 0
                                ? "#1565c0"
                                : value < 0
                                ? "#616161"
                                : "#e65100",
                        fontWeight: 600,
                        fontSize: "12px",
                    }}
                />
            </Box>

            {/* 슬라이더 + 컨트롤 */}
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <IconButton
                    size="small"
                    onClick={handlePlayPause}
                    sx={{
                        bgcolor: isPlaying ? "#ffcdd2" : "#e8f5e9",
                        "&:hover": {
                            bgcolor: isPlaying ? "#ef9a9a" : "#c8e6c9",
                        },
                    }}
                >
                    {isPlaying ? (
                        <PauseIcon fontSize="small" />
                    ) : (
                        <PlayArrowIcon fontSize="small" />
                    )}
                </IconButton>

                <Slider
                    value={value}
                    onChange={handleChange}
                    min={-12}
                    max={3}
                    step={1}
                    marks={marks}
                    valueLabelDisplay="auto"
                    valueLabelFormat={(v) =>
                        v === 0
                            ? "현재"
                            : v < 0
                            ? `${Math.abs(v)}h 전`
                            : `${v}h 후`
                    }
                    sx={{
                        flex: 1,
                        color: getSliderColor(),
                        "& .MuiSlider-markLabel": {
                            fontSize: "10px",
                            color: "#999",
                        },
                        "& .MuiSlider-thumb": {
                            width: 18,
                            height: 18,
                        },
                        "& .MuiSlider-mark[data-index='2']": {
                            width: 3,
                            height: 12,
                            bgcolor: "#0d6efd",
                        },
                    }}
                />

                <IconButton
                    size="small"
                    onClick={handleReset}
                    sx={{
                        bgcolor: "#e3f2fd",
                        "&:hover": { bgcolor: "#bbdefb" },
                    }}
                    title="현재 시간으로 복귀"
                >
                    <MyLocationIcon fontSize="small" />
                </IconButton>
            </Box>

            {/* 미래 시점 안내 */}
            {value > 0 && (
                <Typography
                    variant="caption"
                    sx={{
                        display: "block",
                        textAlign: "center",
                        color: "#e65100",
                        mt: 0.5,
                    }}
                >
                    AI 예측 데이터입니다. 실제와 다를 수 있습니다.
                </Typography>
            )}
        </Box>
    );
};

export default TimelinePanel;
