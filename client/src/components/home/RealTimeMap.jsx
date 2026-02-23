import React, { useState, useCallback } from "react";
import {
    MapContainer,
    TileLayer,
    Marker,
    Popup,
    Tooltip,
    Circle,
    Polyline,
    useMapEvents,
} from "react-leaflet";
import { Icon } from "leaflet";
import {
    useRealTimeStations,
    useUserLocation,
    useNearbyRecommendations,
    useRouteRecommendations,
    useStationSnapshot,
    useAllStationsPrediction,
} from "../../hooks/useBikeData";
import TimelinePanel from "./TimelinePanel";
import RouteSearchPanel from "./RouteSearchPanel";
import StationDetailPanel from "./StationDetailPanel";
import {
    Box,
    Typography,
    Button,
    Chip,
    ToggleButtonGroup,
    ToggleButton,
    IconButton,
} from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";
import DirectionsBikeIcon from "@mui/icons-material/DirectionsBike";
import TimelineIcon from "@mui/icons-material/Timeline";
import NearMeIcon from "@mui/icons-material/NearMe";

// ============================================================
// 아이콘 & 유틸
// ============================================================

const getStationColor = (status) => {
    switch (status) {
        case "empty":
            return "#dc3545";
        case "low":
            return "#fd7e14";
        case "medium":
            return "#0d6efd";
        case "high":
            return "#198754";
        default:
            return "#6c757d";
    }
};

const createStationIcon = (status, bikeCount, isPrediction = false, bikeChange = null) => {
    const color = getStationColor(status);
    const strokeColor = isPrediction ? "#ff9800" : "#fff";
    const changeIndicator =
        bikeChange !== null && bikeChange !== 0
            ? bikeChange > 0
                ? "+"
                : ""
            : "";

    return new Icon({
        iconUrl: `data:image/svg+xml;base64,${btoa(`
            <svg width="36" height="36" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">
                <circle cx="18" cy="18" r="14" fill="${color}" stroke="${strokeColor}" stroke-width="2"/>
                <text x="18" y="22" text-anchor="middle" fill="#fff" font-size="11" font-weight="bold">
                    ${bikeCount}
                </text>
                ${
                    isPrediction && bikeChange !== null && bikeChange !== 0
                        ? `<text x="18" y="8" text-anchor="middle" fill="${bikeChange > 0 ? '#4caf50' : '#f44336'}" font-size="8" font-weight="bold">${changeIndicator}${bikeChange}</text>`
                        : ""
                }
            </svg>
        `)}`,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
        popupAnchor: [0, -18],
    });
};

const createUserIcon = () =>
    new Icon({
        iconUrl: `data:image/svg+xml;base64,${btoa(`
        <svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <circle cx="12" cy="12" r="8" fill="#007bff" stroke="#fff" stroke-width="2"/>
            <circle cx="12" cy="12" r="3" fill="#fff"/>
        </svg>
    `)}`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
    });

const createPinIcon = (color) =>
    new Icon({
        iconUrl: `data:image/svg+xml;base64,${btoa(`
        <svg width="30" height="42" viewBox="0 0 30 42" xmlns="http://www.w3.org/2000/svg">
            <path d="M15 0C6.7 0 0 6.7 0 15c0 10.5 15 27 15 27s15-16.5 15-27C30 6.7 23.3 0 15 0z" fill="${color}"/>
            <circle cx="15" cy="15" r="7" fill="#fff"/>
        </svg>
    `)}`,
        iconSize: [30, 42],
        iconAnchor: [15, 42],
        popupAnchor: [0, -42],
    });

const createStarIcon = (color) =>
    new Icon({
        iconUrl: `data:image/svg+xml;base64,${btoa(`
        <svg width="28" height="28" viewBox="0 0 28 28" xmlns="http://www.w3.org/2000/svg">
            <polygon points="14,2 17.5,10.5 26.5,10.5 19.5,16.5 22,25.5 14,20 6,25.5 8.5,16.5 1.5,10.5 10.5,10.5"
                     fill="${color}" stroke="#fff" stroke-width="1.5"/>
        </svg>
    `)}`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
    });

// ============================================================
// 지도 이벤트 핸들러
// ============================================================

const MapClickHandler = ({ clickMode, onMapClick }) => {
    useMapEvents({
        click: (e) => {
            if (clickMode) {
                onMapClick({ lat: e.latlng.lat, lng: e.latlng.lng });
            }
        },
    });
    return null;
};

// ============================================================
// 메인 컴포넌트
// ============================================================

const RealTimeMap = () => {
    const [selectedStation, setSelectedStation] = useState(null);
    const [showTimeline, setShowTimeline] = useState(false);
    const [showRouteSearch, setShowRouteSearch] = useState(false);
    const [timelineMode, setTimelineMode] = useState("realtime"); // 'realtime' | 'snapshot' | 'prediction'
    const [predictionView, setPredictionView] = useState("current"); // 'current' | '1h' | '2h' | '3h'
    const [mapClickMode, setMapClickMode] = useState(null); // 'start' | 'end' | null
    const [mapClickedPoint, setMapClickedPoint] = useState(null);
    const [routeStart, setRouteStart] = useState(null);
    const [routeEnd, setRouteEnd] = useState(null);

    // 데이터 훅
    const { stations, loading, error, lastUpdated, refetch } =
        useRealTimeStations(30000);
    const { location } = useUserLocation();
    const {
        recommendations,
        getRecommendations,
        loading: recLoading,
    } = useNearbyRecommendations();
    const {
        routeData,
        loading: routeLoading,
        error: routeError,
        getRouteRecommendations,
    } = useRouteRecommendations();
    const { snapshotStations, getSnapshot } = useStationSnapshot();
    const { predictedStations, predictionInfo, getPrediction } =
        useAllStationsPrediction();

    const defaultCenter = { latitude: 37.5665, longitude: 126.978 };
    const mapCenter = location || defaultCenter;

    // 표시할 대여소 결정
    const getDisplayStations = useCallback(() => {
        if (timelineMode === "snapshot" && snapshotStations.length > 0) {
            return { stations: snapshotStations, isPrediction: false };
        }
        if (timelineMode === "prediction" && predictedStations.length > 0) {
            return { stations: predictedStations, isPrediction: true };
        }
        // predictionView로 전체 예측 보기
        if (predictionView !== "current" && predictedStations.length > 0) {
            return { stations: predictedStations, isPrediction: true };
        }
        return { stations, isPrediction: false };
    }, [
        timelineMode,
        snapshotStations,
        predictedStations,
        predictionView,
        stations,
    ]);

    const displayData = getDisplayStations();

    // 타임라인 변경 핸들러
    const handleTimeChange = useCallback(
        (timeInfo) => {
            setTimelineMode(timeInfo.mode);
            if (timeInfo.mode === "snapshot") {
                getSnapshot(timeInfo.time);
            } else if (timeInfo.mode === "prediction") {
                getPrediction(timeInfo.hoursAhead);
            }
        },
        [getSnapshot, getPrediction]
    );

    // 경로 검색
    const handleRouteSearch = useCallback(
        (params) => {
            setRouteStart({ lat: params.start_latitude, lng: params.start_longitude });
            setRouteEnd({ lat: params.end_latitude, lng: params.end_longitude });
            getRouteRecommendations(params);
        },
        [getRouteRecommendations]
    );

    // 지도 클릭 핸들러
    const handleMapClick = useCallback((point) => {
        setMapClickedPoint(point);
    }, []);

    // 주변 추천
    const handleGetRecommendations = useCallback(async () => {
        if (location) {
            await getRecommendations({
                latitude: location.latitude,
                longitude: location.longitude,
                purpose: "rental",
                top_n: 10,
            });
        }
    }, [location, getRecommendations]);

    // 예측 모드 변경
    const handlePredictionViewChange = useCallback(
        (event, newView) => {
            if (newView !== null) {
                setPredictionView(newView);
                if (newView === "current") {
                    setTimelineMode("realtime");
                } else {
                    const hours = parseInt(newView);
                    getPrediction(hours);
                    setTimelineMode("prediction");
                }
            }
        },
        [getPrediction]
    );

    // 대여소 클릭
    const handleStationClick = useCallback((station) => {
        setSelectedStation(station);
    }, []);

    // 총 자전거 수 계산
    const totalBikes = stations.reduce(
        (sum, s) => sum + parseInt(s.parkingBikeTotCnt || 0),
        0
    );

    if (loading && stations.length === 0) {
        return (
            <Box
                sx={{
                    height: "100vh",
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    bgcolor: "#f8f9fa",
                    flexDirection: "column",
                    gap: 2,
                }}
            >
                <div
                    className="spinner-border text-primary"
                    role="status"
                />
                <Typography>실시간 따릉이 데이터 로딩 중...</Typography>
            </Box>
        );
    }

    if (error && stations.length === 0) {
        return (
            <Box
                sx={{
                    height: "100vh",
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    bgcolor: "#f8f9fa",
                }}
            >
                <Box sx={{ textAlign: "center" }}>
                    <Typography variant="h6" color="error" gutterBottom>
                        데이터 로드 오류
                    </Typography>
                    <Typography variant="body2" sx={{ mb: 2 }}>
                        {error}
                    </Typography>
                    <Button variant="contained" onClick={refetch}>
                        다시 시도
                    </Button>
                </Box>
            </Box>
        );
    }

    // 추천 대여소 좌표 목록 (경로 시각화용)
    const departureStations = routeData?.departure_stations || [];
    const arrivalStations = routeData?.arrival_stations || [];

    return (
        <div style={{ position: "relative", height: "100vh" }}>
            {/* ============ 상단 상태 바 ============ */}
            <Box
                sx={{
                    position: "fixed",
                    top: 16,
                    right: 16,
                    zIndex: 1000,
                    display: "flex",
                    flexDirection: "column",
                    gap: 1,
                    alignItems: "flex-end",
                }}
            >
                {/* 상태 정보 */}
                <Box
                    sx={{
                        background: "rgba(255,255,255,0.95)",
                        borderRadius: "12px",
                        boxShadow: "0 2px 12px rgba(0,0,0,0.1)",
                        p: "10px 16px",
                        backdropFilter: "blur(10px)",
                    }}
                >
                    <Box
                        sx={{
                            display: "flex",
                            alignItems: "center",
                            gap: 1.5,
                        }}
                    >
                        <Chip
                            label={`${displayData.stations.length} 대여소`}
                            size="small"
                            sx={{ fontWeight: 600, fontSize: "11px" }}
                        />
                        <Chip
                            label={`${totalBikes} 자전거`}
                            size="small"
                            color="primary"
                            sx={{ fontWeight: 600, fontSize: "11px" }}
                        />
                        {lastUpdated && (
                            <Typography
                                variant="caption"
                                sx={{ color: "#999" }}
                            >
                                {lastUpdated.toLocaleTimeString("ko-KR")}
                            </Typography>
                        )}
                        <IconButton size="small" onClick={refetch}>
                            <RefreshIcon fontSize="small" />
                        </IconButton>
                    </Box>

                    {/* 예측/타임라인 모드 표시 */}
                    {displayData.isPrediction && (
                        <Chip
                            label={`AI 예측 (${predictionInfo?.hoursAhead || "?"}시간 후)`}
                            size="small"
                            sx={{
                                mt: 0.5,
                                bgcolor: "#fff3e0",
                                color: "#e65100",
                                fontWeight: 600,
                                fontSize: "10px",
                            }}
                        />
                    )}
                    {timelineMode === "snapshot" && (
                        <Chip
                            label="과거 데이터"
                            size="small"
                            sx={{
                                mt: 0.5,
                                bgcolor: "#f5f5f5",
                                color: "#616161",
                                fontWeight: 600,
                                fontSize: "10px",
                            }}
                        />
                    )}
                </Box>

                {/* 예측 모드 토글 */}
                <ToggleButtonGroup
                    value={predictionView}
                    exclusive
                    onChange={handlePredictionViewChange}
                    size="small"
                    sx={{
                        bgcolor: "rgba(255,255,255,0.95)",
                        borderRadius: "8px",
                        boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                        "& .MuiToggleButton-root": {
                            fontSize: "11px",
                            px: 1.5,
                            py: 0.5,
                            textTransform: "none",
                            fontWeight: 600,
                        },
                    }}
                >
                    <ToggleButton value="current">현재</ToggleButton>
                    <ToggleButton value="1">1h 후</ToggleButton>
                    <ToggleButton value="2">2h 후</ToggleButton>
                    <ToggleButton value="3">3h 후</ToggleButton>
                </ToggleButtonGroup>

                {/* 기능 버튼들 */}
                <Box sx={{ display: "flex", gap: 0.5 }}>
                    <Button
                        size="small"
                        variant={showRouteSearch ? "contained" : "outlined"}
                        startIcon={<DirectionsBikeIcon />}
                        onClick={() => {
                            setShowRouteSearch(!showRouteSearch);
                            if (showRouteSearch) {
                                setRouteStart(null);
                                setRouteEnd(null);
                            }
                        }}
                        sx={{
                            borderRadius: "8px",
                            textTransform: "none",
                            fontSize: "11px",
                            fontWeight: 600,
                            bgcolor: showRouteSearch
                                ? "#0d6efd"
                                : "rgba(255,255,255,0.95)",
                            boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                        }}
                    >
                        경로 추천
                    </Button>
                    <Button
                        size="small"
                        variant={showTimeline ? "contained" : "outlined"}
                        startIcon={<TimelineIcon />}
                        onClick={() => setShowTimeline(!showTimeline)}
                        sx={{
                            borderRadius: "8px",
                            textTransform: "none",
                            fontSize: "11px",
                            fontWeight: 600,
                            bgcolor: showTimeline
                                ? "#0d6efd"
                                : "rgba(255,255,255,0.95)",
                            boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                        }}
                    >
                        타임라인
                    </Button>
                    <Button
                        size="small"
                        variant="outlined"
                        startIcon={<NearMeIcon />}
                        onClick={handleGetRecommendations}
                        disabled={!location || recLoading}
                        sx={{
                            borderRadius: "8px",
                            textTransform: "none",
                            fontSize: "11px",
                            fontWeight: 600,
                            bgcolor: "rgba(255,255,255,0.95)",
                            boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                        }}
                    >
                        {recLoading ? "..." : "주변 추천"}
                    </Button>
                </Box>

                {/* 범례 */}
                <Box
                    sx={{
                        background: "rgba(255,255,255,0.95)",
                        borderRadius: "8px",
                        p: "8px 12px",
                        boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                        fontSize: "11px",
                    }}
                >
                    <Box sx={{ display: "flex", gap: 1.5 }}>
                        <span>
                            <span style={{ color: "#dc3545" }}>●</span> 없음
                        </span>
                        <span>
                            <span style={{ color: "#fd7e14" }}>●</span> 부족
                        </span>
                        <span>
                            <span style={{ color: "#0d6efd" }}>●</span> 보통
                        </span>
                        <span>
                            <span style={{ color: "#198754" }}>●</span> 충분
                        </span>
                    </Box>
                </Box>
            </Box>

            {/* ============ 경로 검색 패널 ============ */}
            <RouteSearchPanel
                isVisible={showRouteSearch}
                onClose={() => {
                    setShowRouteSearch(false);
                    setRouteStart(null);
                    setRouteEnd(null);
                }}
                onRouteSearch={handleRouteSearch}
                routeData={routeData}
                routeLoading={routeLoading}
                routeError={routeError}
                userLocation={location}
                onSetMapClickMode={setMapClickMode}
                mapClickedPoint={mapClickedPoint}
            />

            {/* ============ 대여소 상세 패널 ============ */}
            {selectedStation && !showRouteSearch && (
                <StationDetailPanel
                    station={selectedStation}
                    onClose={() => setSelectedStation(null)}
                />
            )}

            {/* ============ 지도 ============ */}
            <MapContainer
                style={{ height: "100vh", width: "100%" }}
                center={[mapCenter.latitude, mapCenter.longitude]}
                zoom={13}
            >
                <TileLayer
                    attribution='&copy; <a href="http://osm.org/copyright">OpenStreetMap</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                {/* 지도 클릭 핸들러 */}
                <MapClickHandler
                    clickMode={mapClickMode}
                    onMapClick={handleMapClick}
                />

                {/* 사용자 위치 */}
                {location && (
                    <Marker
                        position={[location.latitude, location.longitude]}
                        icon={createUserIcon()}
                    >
                        <Popup>
                            <strong>내 위치</strong>
                        </Popup>
                    </Marker>
                )}

                {/* 대여소 마커 */}
                {displayData.stations.map((station) => (
                    <Marker
                        key={station.stationId}
                        position={[
                            station.stationLatitude,
                            station.stationLongitude,
                        ]}
                        icon={createStationIcon(
                            station.status,
                            station.parkingBikeTotCnt,
                            displayData.isPrediction,
                            station.bikeChange || null
                        )}
                        eventHandlers={{
                            click: () => handleStationClick(station),
                        }}
                    >
                        <Tooltip sticky>
                            {station.stationName}:{" "}
                            {station.parkingBikeTotCnt}대
                            {displayData.isPrediction &&
                                station.bikeChange !== undefined &&
                                ` (${station.bikeChange > 0 ? "+" : ""}${station.bikeChange})`}
                        </Tooltip>
                    </Marker>
                ))}

                {/* 추천 대여소 하이라이트 */}
                {recommendations.map((rec) => (
                    <Circle
                        key={`rec-${rec.station_id}`}
                        center={[rec.latitude, rec.longitude]}
                        radius={150}
                        pathOptions={{
                            color: "#007bff",
                            fillColor: "#007bff",
                            fillOpacity: 0.1,
                        }}
                    />
                ))}

                {/* 경로: 출발지 핀 */}
                {routeStart && (
                    <Marker
                        position={[routeStart.lat, routeStart.lng]}
                        icon={createPinIcon("#198754")}
                    >
                        <Popup>출발지</Popup>
                    </Marker>
                )}

                {/* 경로: 도착지 핀 */}
                {routeEnd && (
                    <Marker
                        position={[routeEnd.lat, routeEnd.lng]}
                        icon={createPinIcon("#dc3545")}
                    >
                        <Popup>도착지</Popup>
                    </Marker>
                )}

                {/* 경로: 추천 출발 대여소 별 마커 */}
                {departureStations.map((s, i) => (
                    <Marker
                        key={`dep-star-${i}`}
                        position={[s.latitude, s.longitude]}
                        icon={createStarIcon("#198754")}
                    >
                        <Popup>
                            <strong>{s.station_name}</strong>
                            <br />
                            자전거: {s.current_bikes}대 | 점수:{" "}
                            {(s.recommendation_score * 100).toFixed(0)}점
                        </Popup>
                    </Marker>
                ))}

                {/* 경로: 추천 도착 대여소 별 마커 */}
                {arrivalStations.map((s, i) => (
                    <Marker
                        key={`arr-star-${i}`}
                        position={[s.latitude, s.longitude]}
                        icon={createStarIcon("#0d6efd")}
                    >
                        <Popup>
                            <strong>{s.station_name}</strong>
                            <br />빈 거치대:{" "}
                            {s.total_racks - s.current_bikes}개 | 점수:{" "}
                            {(s.recommendation_score * 100).toFixed(0)}점
                        </Popup>
                    </Marker>
                ))}

                {/* 경로: 출발지 → 추천 출발 대여소 점선 */}
                {routeStart &&
                    departureStations.map((s, i) => (
                        <Polyline
                            key={`dep-line-${i}`}
                            positions={[
                                [routeStart.lat, routeStart.lng],
                                [s.latitude, s.longitude],
                            ]}
                            pathOptions={{
                                color: "#198754",
                                dashArray: "8 4",
                                weight: 2,
                                opacity: 0.6,
                            }}
                        />
                    ))}

                {/* 경로: 추천 도착 대여소 → 도착지 점선 */}
                {routeEnd &&
                    arrivalStations.map((s, i) => (
                        <Polyline
                            key={`arr-line-${i}`}
                            positions={[
                                [s.latitude, s.longitude],
                                [routeEnd.lat, routeEnd.lng],
                            ]}
                            pathOptions={{
                                color: "#0d6efd",
                                dashArray: "8 4",
                                weight: 2,
                                opacity: 0.6,
                            }}
                        />
                    ))}

                {/* 경로: 출발 대여소 → 도착 대여소 실선 */}
                {departureStations.length > 0 &&
                    arrivalStations.length > 0 && (
                        <Polyline
                            positions={[
                                [
                                    departureStations[0].latitude,
                                    departureStations[0].longitude,
                                ],
                                [
                                    arrivalStations[0].latitude,
                                    arrivalStations[0].longitude,
                                ],
                            ]}
                            pathOptions={{
                                color: "#fd7e14",
                                weight: 3,
                                opacity: 0.7,
                            }}
                        />
                    )}
            </MapContainer>

            {/* ============ 타임라인 패널 ============ */}
            <TimelinePanel
                isVisible={showTimeline}
                onTimeChange={handleTimeChange}
            />
        </div>
    );
};

export default RealTimeMap;
