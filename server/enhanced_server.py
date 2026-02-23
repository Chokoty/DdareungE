from flask import Flask, request, jsonify
from flask_cors import CORS
import logging
import sqlite3
from datetime import datetime, timedelta
import json
import threading
from sqlite_api import SeoulBikeAPI
from ml_prediction import BikeDemandPredictor
from dynamic_recommendation import DynamicRecommendationSystem

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app, resources={
    r"/*": {"origins": ["http://localhost:3000", "https://dhcryan.github.io"]}
}, supports_credentials=True)

# 설정
DB_PATH = "ddareung.db"
API_KEY = "6d6263746f64686336304e7275786e"

# 클래스 인스턴스 생성 (모두 SQLite)
bike_api = SeoulBikeAPI(API_KEY, DB_PATH)
predictor = BikeDemandPredictor(DB_PATH)
recommender = DynamicRecommendationSystem(DB_PATH)

# 예측 모델 로드
try:
    predictor.load_model('bike_demand_model.joblib')
    recommender.load_predictor_model('bike_demand_model.joblib')
    logger.info("예측 모델 로드 완료")
except Exception as e:
    logger.warning(f"예측 모델 로드 실패 (데이터 축적 후 학습 필요): {e}")

# 서버 시작 시 초기 데이터 수집
def initial_data_collection():
    """서버 시작 시 1회 데이터 수집"""
    try:
        stations = bike_api.get_realtime_station_info()
        if stations:
            bike_api.save_to_database(stations)
            logger.info(f"초기 데이터 수집 완료: {len(stations)}개 대여소")
        else:
            logger.warning("초기 데이터 수집 실패")
    except Exception as e:
        logger.error(f"초기 데이터 수집 오류: {e}")

# ============================================================
# 실시간 대여소 API
# ============================================================

@app.route('/api/stations/realtime', methods=['GET'])
def get_realtime_stations():
    """실시간 대여소 정보 조회 (자동 DB 저장)"""
    try:
        stations = bike_api.get_realtime_station_info()
        if stations:
            # 백그라운드로 DB 저장 (응답 속도 유지)
            threading.Thread(
                target=bike_api.save_to_database,
                args=(stations,),
                daemon=True
            ).start()

            return jsonify({
                'success': True,
                'data': stations,
                'count': len(stations),
                'timestamp': datetime.now().isoformat()
            })
        else:
            return jsonify({
                'success': False,
                'message': '실시간 데이터를 가져올 수 없습니다.'
            }), 500
    except Exception as e:
        logger.error(f"실시간 데이터 조회 오류: {e}")
        return jsonify({
            'success': False,
            'message': '서버 오류가 발생했습니다.'
        }), 500

# ============================================================
# 스냅샷 API (타임라인용)
# ============================================================

@app.route('/api/stations/snapshot', methods=['GET'])
def get_stations_snapshot():
    """특정 시점의 전체 대여소 상태 스냅샷 (타임라인용)"""
    try:
        target_time = request.args.get('time')  # ISO 형식: 2026-02-24T14:00:00

        if not target_time:
            return jsonify({
                'success': False,
                'message': 'time 파라미터가 필요합니다. (예: ?time=2026-02-24T14:00:00)'
            }), 400

        conn = sqlite3.connect(DB_PATH)
        conn.row_factory = sqlite3.Row

        # 지정 시간에 가장 가까운 스냅샷 조회 (±30분 범위)
        query = """
        SELECT station_id, station_name, park_cnt, rack_cnt,
               station_lat, station_lng, collected_at
        FROM realtime_bike_status r1
        WHERE r1.collected_at = (
            SELECT r2.collected_at
            FROM realtime_bike_status r2
            WHERE r2.station_id = r1.station_id
            AND r2.collected_at BETWEEN datetime(?, '-30 minutes') AND datetime(?, '+30 minutes')
            ORDER BY ABS(julianday(r2.collected_at) - julianday(?))
            LIMIT 1
        )
        """

        cursor = conn.execute(query, (target_time, target_time, target_time))
        rows = cursor.fetchall()
        conn.close()

        if rows:
            stations = []
            for row in rows:
                rack_cnt = row['rack_cnt'] if row['rack_cnt'] > 0 else 1
                park_cnt = row['park_cnt']
                availability = park_cnt / rack_cnt

                stations.append({
                    'stationId': row['station_id'],
                    'stationName': row['station_name'],
                    'parkingBikeTotCnt': str(park_cnt),
                    'rackTotCnt': str(rack_cnt),
                    'stationLatitude': str(row['station_lat']),
                    'stationLongitude': str(row['station_lng']),
                    'shared': '0',
                    'availabilityRate': round(availability, 3),
                    'collectedAt': row['collected_at']
                })

            return jsonify({
                'success': True,
                'data': stations,
                'count': len(stations),
                'snapshot_time': target_time,
                'is_prediction': False
            })
        else:
            return jsonify({
                'success': False,
                'message': '해당 시점의 데이터가 없습니다.',
                'snapshot_time': target_time
            }), 404

    except Exception as e:
        logger.error(f"스냅샷 조회 오류: {e}")
        return jsonify({
            'success': False,
            'message': '서버 오류가 발생했습니다.'
        }), 500

@app.route('/api/stations/predict-all', methods=['GET'])
def predict_all_stations():
    """전체 대여소 예측 상태 (타임라인 미래 시점용)"""
    try:
        hours_ahead = request.args.get('hours_ahead', 1, type=int)
        hours_ahead = max(1, min(hours_ahead, 3))  # 1~3시간 범위 제한

        if not predictor.model:
            return jsonify({
                'success': False,
                'message': '예측 모델이 아직 학습되지 않았습니다. 데이터 축적이 필요합니다.',
                'model_available': False
            }), 400

        # 최신 실시간 데이터 기반으로 전체 대여소 예측
        conn = sqlite3.connect(DB_PATH)
        conn.row_factory = sqlite3.Row

        query = """
        SELECT DISTINCT station_id, station_name, park_cnt, rack_cnt,
               station_lat, station_lng, collected_at
        FROM realtime_bike_status r1
        WHERE r1.collected_at = (
            SELECT MAX(r2.collected_at)
            FROM realtime_bike_status r2
            WHERE r2.station_id = r1.station_id
        )
        AND r1.collected_at >= datetime('now', '-1 hour')
        ORDER BY station_id
        """

        cursor = conn.execute(query)
        rows = cursor.fetchall()
        conn.close()

        if not rows:
            return jsonify({
                'success': False,
                'message': '실시간 데이터가 없습니다.'
            }), 404

        predicted_stations = []
        future_time = datetime.now() + timedelta(hours=hours_ahead)

        for row in rows:
            prediction = predictor.predict_demand(row['station_id'], hours_ahead)
            if prediction and len(prediction) >= hours_ahead:
                pred = prediction[hours_ahead - 1]
                rack_cnt = row['rack_cnt'] if row['rack_cnt'] > 0 else 1
                predicted_bikes = pred['predicted_bikes']
                availability = predicted_bikes / rack_cnt

                predicted_stations.append({
                    'stationId': row['station_id'],
                    'stationName': row['station_name'],
                    'parkingBikeTotCnt': str(predicted_bikes),
                    'rackTotCnt': str(rack_cnt),
                    'stationLatitude': str(row['station_lat']),
                    'stationLongitude': str(row['station_lng']),
                    'shared': '0',
                    'availabilityRate': round(availability, 3),
                    'currentBikes': row['park_cnt'],
                    'predictedBikes': predicted_bikes,
                    'bikeChange': predicted_bikes - row['park_cnt']
                })
            else:
                # 예측 실패 시 현재 데이터 그대로 사용
                rack_cnt = row['rack_cnt'] if row['rack_cnt'] > 0 else 1
                predicted_stations.append({
                    'stationId': row['station_id'],
                    'stationName': row['station_name'],
                    'parkingBikeTotCnt': str(row['park_cnt']),
                    'rackTotCnt': str(rack_cnt),
                    'stationLatitude': str(row['station_lat']),
                    'stationLongitude': str(row['station_lng']),
                    'shared': '0',
                    'availabilityRate': round(row['park_cnt'] / rack_cnt, 3),
                    'currentBikes': row['park_cnt'],
                    'predictedBikes': row['park_cnt'],
                    'bikeChange': 0
                })

        return jsonify({
            'success': True,
            'data': predicted_stations,
            'count': len(predicted_stations),
            'hours_ahead': hours_ahead,
            'predicted_time': future_time.isoformat(),
            'is_prediction': True,
            'model_available': True
        })

    except Exception as e:
        logger.error(f"전체 대여소 예측 오류: {e}")
        return jsonify({
            'success': False,
            'message': '서버 오류가 발생했습니다.'
        }), 500

# ============================================================
# 개별 대여소 API
# ============================================================

@app.route('/api/stations/<station_id>/trend', methods=['GET'])
def get_station_trend(station_id):
    """대여소 변화 추이 조회"""
    try:
        hours = request.args.get('hours', 24, type=int)
        df = bike_api.get_station_trend(station_id, hours)

        if df is not None and not df.empty:
            trend_data = df.to_dict('records')
            return jsonify({
                'success': True,
                'data': trend_data,
                'station_id': station_id,
                'hours': hours
            })
        else:
            return jsonify({
                'success': False,
                'message': '추이 데이터를 찾을 수 없습니다. 데이터 축적이 필요합니다.'
            }), 404
    except Exception as e:
        logger.error(f"추이 데이터 조회 오류: {e}")
        return jsonify({
            'success': False,
            'message': '서버 오류가 발생했습니다.'
        }), 500

@app.route('/api/stations/<station_id>/predict', methods=['GET'])
def predict_station_demand(station_id):
    """대여소 수요 예측"""
    try:
        hours_ahead = request.args.get('hours', 3, type=int)

        if not predictor.model:
            return jsonify({
                'success': False,
                'message': '예측 모델이 아직 학습되지 않았습니다.',
                'model_available': False
            }), 400

        predictions = predictor.predict_demand(station_id, hours_ahead)

        if predictions:
            return jsonify({
                'success': True,
                'data': predictions,
                'station_id': station_id,
                'model_available': True
            })
        else:
            return jsonify({
                'success': False,
                'message': '예측 데이터를 생성할 수 없습니다. 해당 대여소의 기록이 부족합니다.'
            }), 400
    except Exception as e:
        logger.error(f"수요 예측 오류: {e}")
        return jsonify({
            'success': False,
            'message': '서버 오류가 발생했습니다.'
        }), 500

# ============================================================
# 추천 API
# ============================================================

@app.route('/api/recommendations/nearby', methods=['POST'])
def get_nearby_recommendations():
    """주변 대여소 추천"""
    try:
        data = request.get_json()

        if not data or 'latitude' not in data or 'longitude' not in data:
            return jsonify({
                'success': False,
                'message': '위치 정보가 필요합니다.'
            }), 400

        user_lat = float(data['latitude'])
        user_lng = float(data['longitude'])
        destination_lat = data.get('destination_latitude')
        destination_lng = data.get('destination_longitude')
        purpose = data.get('purpose', 'rental')
        top_n = data.get('top_n', 5)

        if destination_lat:
            destination_lat = float(destination_lat)
        if destination_lng:
            destination_lng = float(destination_lng)

        recommendations = recommender.get_recommendations(
            user_lat, user_lng, destination_lat, destination_lng, purpose, top_n
        )

        return jsonify({
            'success': True,
            'data': recommendations,
            'request_time': datetime.now().isoformat()
        })

    except Exception as e:
        logger.error(f"추천 시스템 오류: {e}")
        return jsonify({
            'success': False,
            'message': '추천 데이터를 생성할 수 없습니다.'
        }), 500

@app.route('/api/recommendations/route', methods=['POST'])
def get_route_recommendations():
    """경로 기반 추천 (출발-도착 추천 반납 대여소)"""
    try:
        data = request.get_json()

        required_fields = ['start_latitude', 'start_longitude', 'end_latitude', 'end_longitude']
        if not all(field in data for field in required_fields):
            return jsonify({
                'success': False,
                'message': '출발지와 도착지 정보가 필요합니다.'
            }), 400

        start_lat = float(data['start_latitude'])
        start_lng = float(data['start_longitude'])
        end_lat = float(data['end_latitude'])
        end_lng = float(data['end_longitude'])

        route_recommendations = recommender.get_route_recommendations(
            start_lat, start_lng, end_lat, end_lng
        )

        return jsonify({
            'success': True,
            'data': route_recommendations,
            'request_time': datetime.now().isoformat()
        })

    except Exception as e:
        logger.error(f"경로 추천 오류: {e}")
        return jsonify({
            'success': False,
            'message': '경로 추천 데이터를 생성할 수 없습니다.'
        }), 500

# ============================================================
# 관리 API
# ============================================================

@app.route('/api/model/retrain', methods=['POST'])
def retrain_model():
    """모델 재학습"""
    try:
        data = request.get_json()
        days = data.get('days', 30) if data else 30

        df = predictor.load_training_data(days)

        if df is not None and len(df) > 100:
            X, y = predictor.prepare_training_data(df)
            metrics = predictor.train_model(X, y)
            predictor.save_model('bike_demand_model.joblib')
            recommender.load_predictor_model('bike_demand_model.joblib')

            return jsonify({
                'success': True,
                'message': '모델 재학습 완료',
                'metrics': metrics,
                'training_data_days': days,
                'training_records': len(df)
            })
        else:
            record_count = len(df) if df is not None else 0
            return jsonify({
                'success': False,
                'message': f'학습 데이터 부족 (현재 {record_count}건, 최소 100건 필요). 데이터를 더 축적해주세요.'
            }), 400

    except Exception as e:
        logger.error(f"모델 재학습 오류: {e}")
        return jsonify({
            'success': False,
            'message': '모델 재학습 중 오류가 발생했습니다.'
        }), 500

@app.route('/api/data/collect', methods=['POST'])
def manual_data_collection():
    """수동 데이터 수집"""
    try:
        stations = bike_api.get_realtime_station_info()
        if stations:
            success = bike_api.save_to_database(stations)
            if success:
                return jsonify({
                    'success': True,
                    'message': f'{len(stations)}개 대여소 데이터 수집 완료',
                    'collected_at': datetime.now().isoformat()
                })
            else:
                return jsonify({
                    'success': False,
                    'message': '데이터 저장에 실패했습니다.'
                }), 500
        else:
            return jsonify({
                'success': False,
                'message': '실시간 데이터를 가져올 수 없습니다.'
            }), 500
    except Exception as e:
        logger.error(f"수동 데이터 수집 오류: {e}")
        return jsonify({
            'success': False,
            'message': '데이터 수집 중 오류가 발생했습니다.'
        }), 500

# ============================================================
# 시스템 API
# ============================================================

@app.route('/', methods=['GET'])
def index():
    """메인 페이지"""
    return jsonify({
        'message': '따릉이 실시간 API 서버',
        'version': '2.0.0',
        'endpoints': [
            'GET  /health - 서버 상태 확인',
            'GET  /api/stations/realtime - 실시간 대여소 정보',
            'GET  /api/stations/snapshot?time= - 특정 시점 스냅샷',
            'GET  /api/stations/predict-all?hours_ahead= - 전체 예측',
            'GET  /api/stations/<id>/trend?hours= - 대여소 추이',
            'GET  /api/stations/<id>/predict?hours= - 대여소 수요 예측',
            'POST /api/recommendations/nearby - 주변 추천',
            'POST /api/recommendations/route - 경로 추천',
            'POST /api/data/collect - 데이터 수집',
            'POST /api/model/retrain - 모델 재학습'
        ],
        'timestamp': datetime.now().isoformat()
    })

@app.route('/health', methods=['GET'])
def health_check():
    """서비스 상태 확인"""
    # DB 연결 확인
    db_ok = False
    record_count = 0
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.execute("SELECT COUNT(*) FROM realtime_bike_status")
        record_count = cursor.fetchone()[0]
        conn.close()
        db_ok = True
    except Exception:
        pass

    return jsonify({
        'status': 'healthy',
        'timestamp': datetime.now().isoformat(),
        'services': {
            'prediction_model': predictor.model is not None,
            'recommendation_system': True,
            'database': db_ok,
            'db_records': record_count
        }
    })

# 기존 레거시 엔드포인트 유지
@app.route('/search', methods=['POST'])
def legacy_search():
    """기존 검색 기능 → 새 API로 리다이렉트 안내"""
    return jsonify({
        'success': True,
        'message': '이 엔드포인트는 더 이상 사용되지 않습니다.',
        'new_api_endpoints': {
            'nearby': 'POST /api/recommendations/nearby',
            'route': 'POST /api/recommendations/route'
        }
    })

if __name__ == '__main__':
    # 서버 시작 시 초기 데이터 수집 (백그라운드)
    threading.Thread(target=initial_data_collection, daemon=True).start()
    app.run(debug=True, host='0.0.0.0', port=5000)
