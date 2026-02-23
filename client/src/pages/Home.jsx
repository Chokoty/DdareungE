import React from "react";
import RealTimeMap from "../components/home/RealTimeMap";
import { Box, Typography, Chip } from "@mui/material";
import { useServerHealth } from "../hooks/useBikeData";

function Home() {
    const { health, loading: healthLoading } = useServerHealth();

    const canUseRealTime = health && health.status === 'healthy';

    return (
        <div style={{ position: 'relative' }}>
            {/* 제목 + 모드 전환 */}
            <Box
                sx={{
                    position: "fixed",
                    right: 16,
                    top: 16,
                    zIndex: 999,
                    pointerEvents: "none",
                }}
            >
                {/* 제목은 RealTimeMap의 상태 바에 통합되었으므로 여기선 모드 전환만 */}
            </Box>

            {/* 서버 미연결 시 안내 */}
            {!healthLoading && !canUseRealTime && (
                <Box
                    sx={{
                        position: "fixed",
                        top: "50%",
                        left: "50%",
                        transform: "translate(-50%, -50%)",
                        zIndex: 2000,
                        background: "rgba(255,255,255,0.98)",
                        borderRadius: "16px",
                        boxShadow: "0 8px 32px rgba(0,0,0,0.15)",
                        p: 4,
                        textAlign: "center",
                        maxWidth: 400,
                    }}
                >
                    <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>
                        따릉이 프로젝트
                    </Typography>
                    <Chip
                        label="서버 연결 안됨"
                        color="error"
                        sx={{ mb: 2 }}
                    />
                    <Typography variant="body2" sx={{ color: "#666", mb: 2 }}>
                        Flask 서버가 실행 중이지 않습니다.
                    </Typography>
                    <Typography variant="caption" sx={{ color: "#999" }}>
                        <code>cd server && python enhanced_server.py</code>
                        <br />를 실행해주세요.
                    </Typography>
                </Box>
            )}

            {/* 지도 */}
            {canUseRealTime ? (
                <RealTimeMap />
            ) : (
                <Box
                    sx={{
                        height: "100vh",
                        bgcolor: "#f0f2f5",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                    }}
                >
                    <Typography variant="h6" sx={{ color: "#999" }}>
                        서버를 시작하면 실시간 지도가 표시됩니다.
                    </Typography>
                </Box>
            )}
        </div>
    );
}

export default Home;
