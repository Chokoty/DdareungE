import React, { useState, useCallback } from "react";
import {
    Box,
    Typography,
    TextField,
    Button,
    IconButton,
    List,
    ListItem,
    ListItemText,
    Chip,
    CircularProgress,
    Divider,
    Collapse,
} from "@mui/material";
import MyLocationIcon from "@mui/icons-material/MyLocation";
import SearchIcon from "@mui/icons-material/Search";
import DirectionsBikeIcon from "@mui/icons-material/DirectionsBike";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import CloseIcon from "@mui/icons-material/Close";
import SwapVertIcon from "@mui/icons-material/SwapVert";

const RouteSearchPanel = ({
    onRouteSearch,
    routeData,
    routeLoading,
    routeError,
    userLocation,
    onSetMapClickMode,
    mapClickedPoint,
    isVisible = true,
    onClose,
}) => {
    const [startText, setStartText] = useState("");
    const [endText, setEndText] = useState("");
    const [startCoords, setStartCoords] = useState(null);
    const [endCoords, setEndCoords] = useState(null);
    const [isExpanded, setIsExpanded] = useState(true);
    const [geocodeLoading, setGeocodeLoading] = useState(false);
    const [clickMode, setClickMode] = useState(null); // 'start' | 'end' | null

    // Nominatim 지오코딩 (OSM 무료)
    const geocodeAddress = useCallback(async (query) => {
        try {
            setGeocodeLoading(true);
            const bbox = "126.7,37.4,127.2,37.7"; // 서울 bounding box
            const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
                query + " 서울"
            )}&format=json&limit=1&viewbox=${bbox}&bounded=1`;

            const response = await fetch(url, {
                headers: {
                    "Accept-Language": "ko",
                },
            });
            const data = await response.json();

            if (data && data.length > 0) {
                return {
                    lat: parseFloat(data[0].lat),
                    lng: parseFloat(data[0].lon),
                    name: data[0].display_name.split(",")[0],
                };
            }
            return null;
        } catch (err) {
            console.error("지오코딩 실패:", err);
            return null;
        } finally {
            setGeocodeLoading(false);
        }
    }, []);

    // 내 위치 사용
    const useMyLocation = useCallback(() => {
        if (userLocation) {
            setStartCoords({
                lat: userLocation.latitude,
                lng: userLocation.longitude,
            });
            setStartText("내 위치");
        }
    }, [userLocation]);

    // 지도 클릭 모드 활성화
    const enableMapClick = useCallback(
        (type) => {
            setClickMode(type);
            onSetMapClickMode(type);
        },
        [onSetMapClickMode]
    );

    // 지도 클릭 포인트가 변경되면 좌표 설정
    React.useEffect(() => {
        if (mapClickedPoint && clickMode) {
            if (clickMode === "start") {
                setStartCoords(mapClickedPoint);
                setStartText(
                    `${mapClickedPoint.lat.toFixed(4)}, ${mapClickedPoint.lng.toFixed(4)}`
                );
            } else if (clickMode === "end") {
                setEndCoords(mapClickedPoint);
                setEndText(
                    `${mapClickedPoint.lat.toFixed(4)}, ${mapClickedPoint.lng.toFixed(4)}`
                );
            }
            setClickMode(null);
            onSetMapClickMode(null);
        }
    }, [mapClickedPoint, clickMode, onSetMapClickMode]);

    // 텍스트 검색으로 좌표 가져오기
    const searchStart = useCallback(async () => {
        if (!startText || startText === "내 위치") return;
        const result = await geocodeAddress(startText);
        if (result) {
            setStartCoords({ lat: result.lat, lng: result.lng });
            setStartText(result.name);
        }
    }, [startText, geocodeAddress]);

    const searchEnd = useCallback(async () => {
        if (!endText) return;
        const result = await geocodeAddress(endText);
        if (result) {
            setEndCoords({ lat: result.lat, lng: result.lng });
            setEndText(result.name);
        }
    }, [endText, geocodeAddress]);

    // 출발/도착 교환
    const swapLocations = useCallback(() => {
        const tmpText = startText;
        const tmpCoords = startCoords;
        setStartText(endText);
        setStartCoords(endCoords);
        setEndText(tmpText);
        setEndCoords(tmpCoords);
    }, [startText, startCoords, endText, endCoords]);

    // 경로 검색 실행
    const handleSearch = useCallback(() => {
        if (!startCoords || !endCoords) return;
        onRouteSearch({
            start_latitude: startCoords.lat,
            start_longitude: startCoords.lng,
            end_latitude: endCoords.lat,
            end_longitude: endCoords.lng,
        });
    }, [startCoords, endCoords, onRouteSearch]);

    const getScoreColor = (score) => {
        if (score >= 0.7) return "#198754";
        if (score >= 0.4) return "#fd7e14";
        return "#dc3545";
    };

    if (!isVisible) return null;

    return (
        <Box
            sx={{
                position: "fixed",
                left: 16,
                top: 16,
                zIndex: 1001,
                background: "rgba(255,255,255,0.97)",
                borderRadius: "12px",
                boxShadow: "0 4px 20px rgba(0,0,0,0.15)",
                width: 340,
                maxHeight: "calc(100vh - 100px)",
                overflow: "auto",
                backdropFilter: "blur(10px)",
            }}
        >
            {/* 헤더 */}
            <Box
                sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    p: "12px 16px",
                    borderBottom: "1px solid #eee",
                }}
            >
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <DirectionsBikeIcon sx={{ color: "#0d6efd" }} />
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                        경로 추천
                    </Typography>
                </Box>
                <Box>
                    <IconButton
                        size="small"
                        onClick={() => setIsExpanded(!isExpanded)}
                    >
                        {isExpanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                    </IconButton>
                    <IconButton size="small" onClick={onClose}>
                        <CloseIcon fontSize="small" />
                    </IconButton>
                </Box>
            </Box>

            <Collapse in={isExpanded}>
                {/* 출발/도착 입력 */}
                <Box sx={{ p: 2 }}>
                    {/* 출발지 */}
                    <Box sx={{ display: "flex", gap: 0.5, mb: 1 }}>
                        <TextField
                            size="small"
                            fullWidth
                            placeholder="출발지 (지도 클릭 또는 검색)"
                            value={startText}
                            onChange={(e) => setStartText(e.target.value)}
                            onKeyPress={(e) =>
                                e.key === "Enter" && searchStart()
                            }
                            sx={{
                                "& .MuiOutlinedInput-root": {
                                    borderRadius: "8px",
                                    fontSize: "13px",
                                },
                            }}
                            InputProps={{
                                startAdornment: (
                                    <Box
                                        sx={{
                                            width: 10,
                                            height: 10,
                                            borderRadius: "50%",
                                            bgcolor: "#198754",
                                            mr: 1,
                                            flexShrink: 0,
                                        }}
                                    />
                                ),
                            }}
                        />
                        <IconButton
                            size="small"
                            onClick={searchStart}
                            disabled={geocodeLoading}
                        >
                            <SearchIcon fontSize="small" />
                        </IconButton>
                        <IconButton size="small" onClick={useMyLocation}>
                            <MyLocationIcon fontSize="small" />
                        </IconButton>
                        <Button
                            size="small"
                            variant={
                                clickMode === "start" ? "contained" : "outlined"
                            }
                            onClick={() => enableMapClick("start")}
                            sx={{
                                minWidth: "auto",
                                px: 1,
                                fontSize: "11px",
                                borderRadius: "8px",
                            }}
                        >
                            지도
                        </Button>
                    </Box>

                    {/* 교환 버튼 */}
                    <Box sx={{ display: "flex", justifyContent: "center" }}>
                        <IconButton size="small" onClick={swapLocations}>
                            <SwapVertIcon fontSize="small" />
                        </IconButton>
                    </Box>

                    {/* 도착지 */}
                    <Box sx={{ display: "flex", gap: 0.5, mb: 1.5 }}>
                        <TextField
                            size="small"
                            fullWidth
                            placeholder="도착지 (지도 클릭 또는 검색)"
                            value={endText}
                            onChange={(e) => setEndText(e.target.value)}
                            onKeyPress={(e) =>
                                e.key === "Enter" && searchEnd()
                            }
                            sx={{
                                "& .MuiOutlinedInput-root": {
                                    borderRadius: "8px",
                                    fontSize: "13px",
                                },
                            }}
                            InputProps={{
                                startAdornment: (
                                    <Box
                                        sx={{
                                            width: 10,
                                            height: 10,
                                            borderRadius: "50%",
                                            bgcolor: "#dc3545",
                                            mr: 1,
                                            flexShrink: 0,
                                        }}
                                    />
                                ),
                            }}
                        />
                        <IconButton
                            size="small"
                            onClick={searchEnd}
                            disabled={geocodeLoading}
                        >
                            <SearchIcon fontSize="small" />
                        </IconButton>
                        <Button
                            size="small"
                            variant={
                                clickMode === "end" ? "contained" : "outlined"
                            }
                            onClick={() => enableMapClick("end")}
                            sx={{
                                minWidth: "auto",
                                px: 1,
                                fontSize: "11px",
                                borderRadius: "8px",
                            }}
                        >
                            지도
                        </Button>
                    </Box>

                    {/* 검색 버튼 */}
                    <Button
                        fullWidth
                        variant="contained"
                        onClick={handleSearch}
                        disabled={
                            !startCoords || !endCoords || routeLoading
                        }
                        startIcon={
                            routeLoading ? (
                                <CircularProgress size={16} />
                            ) : (
                                <SearchIcon />
                            )
                        }
                        sx={{
                            borderRadius: "8px",
                            textTransform: "none",
                            fontWeight: 600,
                            bgcolor: "#0d6efd",
                        }}
                    >
                        {routeLoading ? "검색 중..." : "경로 검색"}
                    </Button>

                    {/* 지도 클릭 안내 */}
                    {clickMode && (
                        <Typography
                            variant="caption"
                            sx={{
                                display: "block",
                                textAlign: "center",
                                mt: 1,
                                color: "#e65100",
                                fontWeight: 600,
                            }}
                        >
                            지도를 클릭하여{" "}
                            {clickMode === "start" ? "출발지" : "도착지"}를
                            선택하세요
                        </Typography>
                    )}
                </Box>

                {/* 에러 표시 */}
                {routeError && (
                    <Box sx={{ px: 2, pb: 1 }}>
                        <Typography
                            variant="caption"
                            sx={{ color: "#dc3545" }}
                        >
                            {routeError}
                        </Typography>
                    </Box>
                )}

                {/* 검색 결과 */}
                {routeData && (
                    <Box sx={{ px: 2, pb: 2 }}>
                        <Divider sx={{ mb: 1.5 }} />

                        {/* 경로 정보 */}
                        <Box
                            sx={{
                                display: "flex",
                                justifyContent: "center",
                                gap: 2,
                                mb: 1.5,
                            }}
                        >
                            <Chip
                                label={`${routeData.route_info?.total_distance_km || 0}km`}
                                size="small"
                                sx={{
                                    bgcolor: "#e3f2fd",
                                    fontWeight: 600,
                                }}
                            />
                            <Chip
                                icon={
                                    <DirectionsBikeIcon
                                        sx={{ fontSize: 14 }}
                                    />
                                }
                                label={`${routeData.route_info?.estimated_bike_time_minutes || 0}분`}
                                size="small"
                                sx={{
                                    bgcolor: "#e8f5e9",
                                    fontWeight: 600,
                                }}
                            />
                        </Box>

                        {/* 출발 대여소 추천 */}
                        <Typography
                            variant="body2"
                            sx={{
                                fontWeight: 700,
                                color: "#198754",
                                mb: 0.5,
                            }}
                        >
                            출발 대여소 (대여)
                        </Typography>
                        <List dense disablePadding>
                            {(routeData.departure_stations || []).map(
                                (station, idx) => (
                                    <ListItem
                                        key={`dep-${idx}`}
                                        sx={{
                                            bgcolor: "#f8f9fa",
                                            borderRadius: "8px",
                                            mb: 0.5,
                                            px: 1.5,
                                        }}
                                    >
                                        <ListItemText
                                            primary={
                                                <Typography
                                                    variant="body2"
                                                    sx={{ fontWeight: 600, fontSize: "12px" }}
                                                >
                                                    {station.station_name}
                                                </Typography>
                                            }
                                            secondary={
                                                <Box
                                                    component="span"
                                                    sx={{
                                                        display: "flex",
                                                        gap: 1,
                                                        mt: 0.3,
                                                    }}
                                                >
                                                    <Chip
                                                        label={`${station.current_bikes}대`}
                                                        size="small"
                                                        sx={{
                                                            height: 20,
                                                            fontSize: "10px",
                                                        }}
                                                    />
                                                    <Chip
                                                        label={`${station.distance_km}km`}
                                                        size="small"
                                                        sx={{
                                                            height: 20,
                                                            fontSize: "10px",
                                                        }}
                                                    />
                                                    <Chip
                                                        label={`도보 ${station.walking_time_minutes}분`}
                                                        size="small"
                                                        sx={{
                                                            height: 20,
                                                            fontSize: "10px",
                                                        }}
                                                    />
                                                    <Chip
                                                        label={`${(station.recommendation_score * 100).toFixed(0)}점`}
                                                        size="small"
                                                        sx={{
                                                            height: 20,
                                                            fontSize: "10px",
                                                            bgcolor:
                                                                getScoreColor(
                                                                    station.recommendation_score
                                                                ) + "22",
                                                            color: getScoreColor(
                                                                station.recommendation_score
                                                            ),
                                                            fontWeight: 700,
                                                        }}
                                                    />
                                                </Box>
                                            }
                                        />
                                    </ListItem>
                                )
                            )}
                        </List>

                        {/* 도착 반납소 추천 */}
                        <Typography
                            variant="body2"
                            sx={{
                                fontWeight: 700,
                                color: "#0d6efd",
                                mb: 0.5,
                                mt: 1.5,
                            }}
                        >
                            도착 반납소 (반납 추천)
                        </Typography>
                        <List dense disablePadding>
                            {(routeData.arrival_stations || []).map(
                                (station, idx) => (
                                    <ListItem
                                        key={`arr-${idx}`}
                                        sx={{
                                            bgcolor: "#f0f4ff",
                                            borderRadius: "8px",
                                            mb: 0.5,
                                            px: 1.5,
                                        }}
                                    >
                                        <ListItemText
                                            primary={
                                                <Typography
                                                    variant="body2"
                                                    sx={{ fontWeight: 600, fontSize: "12px" }}
                                                >
                                                    {station.station_name}
                                                </Typography>
                                            }
                                            secondary={
                                                <Box
                                                    component="span"
                                                    sx={{
                                                        display: "flex",
                                                        gap: 1,
                                                        mt: 0.3,
                                                    }}
                                                >
                                                    <Chip
                                                        label={`빈 거치대 ${station.total_racks - station.current_bikes}개`}
                                                        size="small"
                                                        sx={{
                                                            height: 20,
                                                            fontSize: "10px",
                                                        }}
                                                    />
                                                    <Chip
                                                        label={`${station.distance_km}km`}
                                                        size="small"
                                                        sx={{
                                                            height: 20,
                                                            fontSize: "10px",
                                                        }}
                                                    />
                                                    <Chip
                                                        label={`도보 ${station.walking_time_minutes}분`}
                                                        size="small"
                                                        sx={{
                                                            height: 20,
                                                            fontSize: "10px",
                                                        }}
                                                    />
                                                    <Chip
                                                        label={`${(station.recommendation_score * 100).toFixed(0)}점`}
                                                        size="small"
                                                        sx={{
                                                            height: 20,
                                                            fontSize: "10px",
                                                            bgcolor:
                                                                getScoreColor(
                                                                    station.recommendation_score
                                                                ) + "22",
                                                            color: getScoreColor(
                                                                station.recommendation_score
                                                            ),
                                                            fontWeight: 700,
                                                        }}
                                                    />
                                                </Box>
                                            }
                                        />
                                    </ListItem>
                                )
                            )}
                        </List>
                    </Box>
                )}
            </Collapse>
        </Box>
    );
};

export default RouteSearchPanel;
