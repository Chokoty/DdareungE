import React, { useEffect } from "react";
import {
    Box,
    Typography,
    IconButton,
    LinearProgress,
    Chip,
    Divider,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import TrendingDownIcon from "@mui/icons-material/TrendingDown";
import TrendingFlatIcon from "@mui/icons-material/TrendingFlat";
import { useStationPrediction, useStationTrend } from "../../hooks/useBikeData";

const StationDetailPanel = ({ station, onClose }) => {
    const {
        predictions,
        loading: predLoading,
        error: predError,
        getPrediction,
    } = useStationPrediction();

    const {
        trendData,
        loading: trendLoading,
        getTrend,
    } = useStationTrend();

    useEffect(() => {
        if (station?.stationId) {
            getPrediction(station.stationId, 3);
            getTrend(station.stationId, 12);
        }
    }, [station?.stationId, getPrediction, getTrend]);

    if (!station) return null;

    const bikeCount = parseInt(station.parkingBikeTotCnt) || 0;
    const rackCount = parseInt(station.rackTotCnt) || 1;
    const availRate = (bikeCount / rackCount) * 100;

    const getStatusColor = (rate) => {
        if (rate === 0) return "#dc3545";
        if (rate <= 20) return "#fd7e14";
        if (rate >= 80) return "#198754";
        return "#0d6efd";
    };

    const getStatusLabel = (rate) => {
        if (rate === 0) return "비어있음";
        if (rate <= 20) return "부족";
        if (rate >= 80) return "충분";
        return "보통";
    };

    const statusColor = getStatusColor(availRate);

    const getPredictionIcon = (change) => {
        if (change > 0)
            return <TrendingUpIcon sx={{ color: "#198754", fontSize: 16 }} />;
        if (change < 0)
            return <TrendingDownIcon sx={{ color: "#dc3545", fontSize: 16 }} />;
        return <TrendingFlatIcon sx={{ color: "#6c757d", fontSize: 16 }} />;
    };

    // 트렌드 시각화 데이터 (최근 12건)
    const trendBars = trendData.slice(0, 12).reverse();
    const maxBikes = Math.max(...trendBars.map((d) => d.park_cnt || 0), rackCount);

    return (
        <Box
            sx={{
                position: "fixed",
                right: 16,
                top: 140,
                zIndex: 1001,
                background: "rgba(255,255,255,0.97)",
                borderRadius: "12px",
                boxShadow: "0 4px 20px rgba(0,0,0,0.15)",
                width: 300,
                maxHeight: "calc(100vh - 200px)",
                overflow: "auto",
                backdropFilter: "blur(10px)",
            }}
        >
            {/* 헤더 */}
            <Box
                sx={{
                    display: "flex",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    p: "12px 16px",
                    borderBottom: "1px solid #eee",
                }}
            >
                <Box sx={{ flex: 1 }}>
                    <Typography
                        variant="subtitle2"
                        sx={{ fontWeight: 700, lineHeight: 1.3 }}
                    >
                        {station.stationName}
                    </Typography>
                    <Typography variant="caption" sx={{ color: "#999" }}>
                        {station.stationId}
                    </Typography>
                </Box>
                <IconButton size="small" onClick={onClose}>
                    <CloseIcon fontSize="small" />
                </IconButton>
            </Box>

            <Box sx={{ p: 2 }}>
                {/* 현재 상태 */}
                <Box sx={{ mb: 2 }}>
                    <Box
                        sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            mb: 0.5,
                        }}
                    >
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            현재 상태
                        </Typography>
                        <Chip
                            label={getStatusLabel(availRate)}
                            size="small"
                            sx={{
                                bgcolor: statusColor + "22",
                                color: statusColor,
                                fontWeight: 700,
                                height: 22,
                                fontSize: "11px",
                            }}
                        />
                    </Box>

                    <Box
                        sx={{
                            display: "flex",
                            justifyContent: "center",
                            alignItems: "baseline",
                            my: 1,
                        }}
                    >
                        <Typography
                            variant="h3"
                            sx={{
                                fontWeight: 800,
                                color: statusColor,
                                lineHeight: 1,
                            }}
                        >
                            {bikeCount}
                        </Typography>
                        <Typography
                            variant="body1"
                            sx={{ color: "#999", ml: 0.5 }}
                        >
                            / {rackCount}
                        </Typography>
                    </Box>

                    <LinearProgress
                        variant="determinate"
                        value={availRate}
                        sx={{
                            height: 8,
                            borderRadius: 4,
                            bgcolor: "#f0f0f0",
                            "& .MuiLinearProgress-bar": {
                                bgcolor: statusColor,
                                borderRadius: 4,
                            },
                        }}
                    />
                    <Typography
                        variant="caption"
                        sx={{
                            display: "block",
                            textAlign: "center",
                            mt: 0.5,
                            color: "#999",
                        }}
                    >
                        이용률 {availRate.toFixed(0)}%
                    </Typography>
                </Box>

                <Divider sx={{ mb: 2 }} />

                {/* 예측 정보 */}
                <Box sx={{ mb: 2 }}>
                    <Typography
                        variant="body2"
                        sx={{ fontWeight: 600, mb: 1 }}
                    >
                        예측 (1~3시간 후)
                    </Typography>

                    {predLoading && (
                        <Box sx={{ textAlign: "center", py: 1 }}>
                            <Typography variant="caption" sx={{ color: "#999" }}>
                                예측 데이터 로딩 중...
                            </Typography>
                        </Box>
                    )}

                    {predError && (
                        <Box
                            sx={{
                                bgcolor: "#fff3e0",
                                borderRadius: "8px",
                                p: 1.5,
                            }}
                        >
                            <Typography
                                variant="caption"
                                sx={{ color: "#e65100" }}
                            >
                                데이터가 충분히 축적되면 예측이 가능합니다.
                            </Typography>
                        </Box>
                    )}

                    {!predLoading && !predError && predictions.length > 0 && (
                        <Box sx={{ display: "flex", gap: 1 }}>
                            {predictions.map((pred, idx) => {
                                const predRate =
                                    (pred.predicted_bikes / rackCount) * 100;
                                const change =
                                    pred.predicted_bikes - bikeCount;
                                return (
                                    <Box
                                        key={idx}
                                        sx={{
                                            flex: 1,
                                            bgcolor: "#f8f9fa",
                                            borderRadius: "8px",
                                            p: 1,
                                            textAlign: "center",
                                        }}
                                    >
                                        <Typography
                                            variant="caption"
                                            sx={{
                                                color: "#666",
                                                fontWeight: 600,
                                            }}
                                        >
                                            {pred.hours_ahead}시간 후
                                        </Typography>
                                        <Box
                                            sx={{
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "center",
                                                gap: 0.3,
                                                mt: 0.5,
                                            }}
                                        >
                                            {getPredictionIcon(change)}
                                            <Typography
                                                variant="h6"
                                                sx={{
                                                    fontWeight: 800,
                                                    color: getStatusColor(
                                                        predRate
                                                    ),
                                                    fontSize: "18px",
                                                }}
                                            >
                                                {pred.predicted_bikes}
                                            </Typography>
                                        </Box>
                                        <Typography
                                            variant="caption"
                                            sx={{
                                                color:
                                                    change > 0
                                                        ? "#198754"
                                                        : change < 0
                                                        ? "#dc3545"
                                                        : "#666",
                                                fontWeight: 600,
                                            }}
                                        >
                                            {change > 0 ? "+" : ""}
                                            {change}대
                                        </Typography>
                                    </Box>
                                );
                            })}
                        </Box>
                    )}
                </Box>

                <Divider sx={{ mb: 2 }} />

                {/* 트렌드 차트 (CSS 바 차트) */}
                <Box>
                    <Typography
                        variant="body2"
                        sx={{ fontWeight: 600, mb: 1 }}
                    >
                        최근 변화 추이
                    </Typography>

                    {trendLoading && (
                        <Typography variant="caption" sx={{ color: "#999" }}>
                            로딩 중...
                        </Typography>
                    )}

                    {!trendLoading && trendBars.length > 0 ? (
                        <Box
                            sx={{
                                display: "flex",
                                alignItems: "flex-end",
                                gap: "3px",
                                height: 80,
                                bgcolor: "#f8f9fa",
                                borderRadius: "8px",
                                p: 1,
                            }}
                        >
                            {trendBars.map((d, idx) => {
                                const height =
                                    maxBikes > 0
                                        ? ((d.park_cnt || 0) / maxBikes) * 100
                                        : 0;
                                const rate =
                                    rackCount > 0
                                        ? ((d.park_cnt || 0) / rackCount) * 100
                                        : 0;
                                return (
                                    <Box
                                        key={idx}
                                        sx={{
                                            flex: 1,
                                            height: `${Math.max(height, 2)}%`,
                                            bgcolor: getStatusColor(rate),
                                            borderRadius: "2px 2px 0 0",
                                            opacity: 0.8,
                                            transition: "height 0.3s",
                                            "&:hover": { opacity: 1 },
                                        }}
                                        title={`${d.park_cnt}대 (${new Date(d.collected_at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })})`}
                                    />
                                );
                            })}
                        </Box>
                    ) : (
                        !trendLoading && (
                            <Box
                                sx={{
                                    bgcolor: "#f8f9fa",
                                    borderRadius: "8px",
                                    p: 1.5,
                                    textAlign: "center",
                                }}
                            >
                                <Typography
                                    variant="caption"
                                    sx={{ color: "#999" }}
                                >
                                    데이터가 축적되면 변화 추이를 확인할 수
                                    있습니다.
                                </Typography>
                            </Box>
                        )
                    )}

                    {trendBars.length > 0 && (
                        <Box
                            sx={{
                                display: "flex",
                                justifyContent: "space-between",
                                mt: 0.3,
                            }}
                        >
                            <Typography
                                variant="caption"
                                sx={{ color: "#999", fontSize: "9px" }}
                            >
                                {trendBars.length > 0 &&
                                    new Date(
                                        trendBars[0].collected_at
                                    ).toLocaleTimeString("ko-KR", {
                                        hour: "2-digit",
                                        minute: "2-digit",
                                    })}
                            </Typography>
                            <Typography
                                variant="caption"
                                sx={{ color: "#999", fontSize: "9px" }}
                            >
                                현재
                            </Typography>
                        </Box>
                    )}
                </Box>
            </Box>
        </Box>
    );
};

export default StationDetailPanel;
