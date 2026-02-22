import React from 'react';
import {
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
  ComposedChart,
} from 'recharts';

const CONGESTION_COLORS = {
  very_busy: '#dc3545',
  busy: '#fd7e14',
  normal: '#0d6efd',
  quiet: '#198754',
  empty: '#6c757d',
};

const CONGESTION_LABELS = {
  very_busy: '매우 혼잡',
  busy: '혼잡',
  normal: '보통',
  quiet: '여유',
  empty: '한산',
};

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload || !payload.length) return null;
  const data = payload[0].payload;
  const color = CONGESTION_COLORS[data.congestion_level] || '#6c757d';
  const label = CONGESTION_LABELS[data.congestion_level] || '';

  return (
    <div style={{
      background: '#fff',
      border: '1px solid #ddd',
      borderRadius: 8,
      padding: '10px 14px',
      boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
      fontSize: 13,
      lineHeight: 1.6,
    }}>
      <div style={{ fontWeight: 700, marginBottom: 4 }}>
        {data.time_label}
        {data.is_current && <span style={{ color: '#0d6efd', marginLeft: 6 }}>(현재)</span>}
        {data.is_rush_hour && <span style={{ color: '#dc3545', marginLeft: 6 }}>출퇴근</span>}
      </div>
      <div>
        예상 자전거: <strong>{data.predicted_bikes}대</strong>
      </div>
      <div>
        빈 거치대: <strong>{data.predicted_empty_racks}대</strong>
      </div>
      <div>
        이용률: <strong>{(data.usage_rate * 100).toFixed(0)}%</strong>
      </div>
      <div style={{ color, fontWeight: 600 }}>
        혼잡도: {label}
      </div>
    </div>
  );
};

const CongestionChart = ({ data, loading, error }) => {
  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '20px 0', color: '#6c757d' }}>
        혼잡도 예측 로딩 중...
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ textAlign: 'center', padding: '10px 0', color: '#dc3545', fontSize: 13 }}>
        {error}
      </div>
    );
  }

  if (!data || !data.hourly_predictions) return null;

  const { hourly_predictions, current_hour, total_racks, current_bikes } = data;

  // 현재 시간부터 24시간 정렬
  const sorted = [...hourly_predictions].sort((a, b) => {
    const aOff = (a.hour - current_hour + 24) % 24;
    const bOff = (b.hour - current_hour + 24) % 24;
    return aOff - bOff;
  });

  // 차트 데이터에 색상 추가
  const chartData = sorted.map(item => ({
    ...item,
    fillColor: CONGESTION_COLORS[item.congestion_level] || '#6c757d',
  }));

  // 현재 시간 요약
  const currentPrediction = hourly_predictions.find(p => p.is_current);

  return (
    <div style={{ width: '100%' }}>
      {/* 헤더 */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
        padding: '0 4px',
      }}>
        <div style={{ fontSize: 14, fontWeight: 700 }}>
          24시간 혼잡도 예측
        </div>
        <div style={{ fontSize: 12, color: '#6c757d' }}>
          {data.is_weekend ? '주말' : '평일'} 패턴
        </div>
      </div>

      {/* 현재 상태 요약 카드 */}
      {currentPrediction && (
        <div style={{
          display: 'flex',
          gap: 8,
          marginBottom: 12,
        }}>
          <StatusCard
            label="현재 자전거"
            value={`${current_bikes}대`}
            sub={`/ ${total_racks}`}
            color="#0d6efd"
          />
          <StatusCard
            label="현재 혼잡도"
            value={CONGESTION_LABELS[currentPrediction.congestion_level]}
            sub={`이용률 ${(currentPrediction.usage_rate * 100).toFixed(0)}%`}
            color={CONGESTION_COLORS[currentPrediction.congestion_level]}
          />
        </div>
      )}

      {/* 차트 */}
      <ResponsiveContainer width="100%" height={160}>
        <ComposedChart data={chartData} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
          <defs>
            <linearGradient id="colorBikes" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#0d6efd" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#0d6efd" stopOpacity={0.05} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
          <XAxis
            dataKey="time_label"
            tick={{ fontSize: 10, fill: '#6c757d' }}
            interval={3}
          />
          <YAxis
            tick={{ fontSize: 10, fill: '#6c757d' }}
            domain={[0, total_racks]}
          />
          <Tooltip content={<CustomTooltip />} />
          <ReferenceLine
            x={chartData[0]?.time_label}
            stroke="#0d6efd"
            strokeDasharray="3 3"
            label={{ value: '현재', position: 'top', fill: '#0d6efd', fontSize: 10 }}
          />
          <Area
            type="monotone"
            dataKey="predicted_bikes"
            stroke="#0d6efd"
            strokeWidth={2}
            fill="url(#colorBikes)"
            name="예상 자전거"
          />
          {/* 러시아워 구간 표시 */}
          {chartData.filter(d => d.is_rush_hour).map(d => (
            <ReferenceLine
              key={d.hour}
              x={d.time_label}
              stroke="#dc354540"
              strokeWidth={8}
            />
          ))}
        </ComposedChart>
      </ResponsiveContainer>

      {/* 시간대별 혼잡도 바 */}
      <div style={{
        display: 'flex',
        gap: 1,
        marginTop: 8,
        borderRadius: 4,
        overflow: 'hidden',
      }}>
        {chartData.map((item, i) => (
          <div
            key={item.hour}
            style={{
              flex: 1,
              height: 8,
              background: CONGESTION_COLORS[item.congestion_level],
              opacity: item.is_current ? 1 : 0.6,
              position: 'relative',
            }}
            title={`${item.time_label} - ${CONGESTION_LABELS[item.congestion_level]}`}
          />
        ))}
      </div>

      {/* 범례 */}
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        gap: 12,
        marginTop: 8,
        fontSize: 11,
        color: '#6c757d',
      }}>
        {Object.entries(CONGESTION_LABELS).map(([key, label]) => (
          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
            <span style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: CONGESTION_COLORS[key],
              display: 'inline-block',
            }} />
            {label}
          </div>
        ))}
      </div>

      {/* 추천 시간대 */}
      <BestTimeRecommendation predictions={chartData} currentHour={current_hour} />
    </div>
  );
};

const StatusCard = ({ label, value, sub, color }) => (
  <div style={{
    flex: 1,
    background: '#f8f9fa',
    borderRadius: 6,
    padding: '8px 10px',
    borderLeft: `3px solid ${color}`,
  }}>
    <div style={{ fontSize: 11, color: '#6c757d' }}>{label}</div>
    <div style={{ fontSize: 16, fontWeight: 700, color }}>{value}</div>
    <div style={{ fontSize: 11, color: '#adb5bd' }}>{sub}</div>
  </div>
);

const BestTimeRecommendation = ({ predictions, currentHour }) => {
  if (!predictions || predictions.length === 0) return null;

  // 대여 최적: 자전거가 가장 많은 시간
  const bestRental = [...predictions]
    .filter((_, i) => i > 0) // 현재 시간 제외
    .sort((a, b) => b.predicted_bikes - a.predicted_bikes)[0];

  // 반납 최적: 빈 거치대가 가장 많은 시간
  const bestReturn = [...predictions]
    .filter((_, i) => i > 0)
    .sort((a, b) => b.predicted_empty_racks - a.predicted_empty_racks)[0];

  return (
    <div style={{
      marginTop: 10,
      padding: '8px 10px',
      background: '#f0f7ff',
      borderRadius: 6,
      fontSize: 12,
    }}>
      <div style={{ fontWeight: 600, marginBottom: 4, color: '#0d6efd' }}>
        추천 시간대
      </div>
      <div style={{ display: 'flex', gap: 16 }}>
        <div>
          <span style={{ color: '#198754' }}>대여</span>{' '}
          <strong>{bestRental?.time_label}</strong>{' '}
          <span style={{ color: '#6c757d' }}>({bestRental?.predicted_bikes}대)</span>
        </div>
        <div>
          <span style={{ color: '#fd7e14' }}>반납</span>{' '}
          <strong>{bestReturn?.time_label}</strong>{' '}
          <span style={{ color: '#6c757d' }}>(빈 거치대 {bestReturn?.predicted_empty_racks}개)</span>
        </div>
      </div>
    </div>
  );
};

export default CongestionChart;
