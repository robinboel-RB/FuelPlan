"""Exercise the Vercel HTTP handler with synthetic phone input and no network."""
from http.client import HTTPResponse
from io import BytesIO
import json
import unittest

from api.fueling_core import handler


class MemoryConnection:
    def __init__(self, data=b""):
        self.file = BytesIO(data)
        self.written = BytesIO()

    def makefile(self, *_args):
        return self.file

    def sendall(self, data):
        self.written.write(data)


def post(payload):
    body = json.dumps(payload).encode()
    request = MemoryConnection(
        b"POST /api/fueling_core HTTP/1.0\r\n"
        b"Content-Type: application/json\r\n"
        + f"Content-Length: {len(body)}\r\n\r\n".encode() + body
    )
    handler(request, ("127.0.0.1", 0), None)
    response = HTTPResponse(MemoryConnection(request.written.getvalue()))
    response.begin()
    return response.status, json.loads(response.read())


class FuelingFunctionTests(unittest.TestCase):
    def test_vercel_handler_shape_for_phone_adapter(self):
        status, body = post({
            "user": {
                "gender": 1, "age": 26, "weight_kg": 70, "height_m": 1.8,
                "resting_hr": 53, "max_hr": 193, "body_fat_pct": 0.12,
                "vo2max": 60, "running_level": 1,
            },
            "session_points": [
                {
                    "minute": minute, "temperature_c": 20, "heart_rate": 140,
                    "pace_min_per_km": 5.5, "slope": 0.0177,
                    "terrain_index": 1.05, "cumulative_ascent_m": 0,
                    "cumulative_descent_m": 0,
                }
                for minute in range(1, 181)
            ],
            "carb_trigger_size_g": 30,
        })
        self.assertEqual(status, 200)
        self.assertTrue(body["ok"])
        self.assertEqual(len(body["result"]["timeline"]), 180)
        self.assertGreater(body["result"]["total_kcal"], 0)

    def test_rejects_oversized_or_invalid_input_before_calculation(self):
        for payload in ([], {"user": {}, "session_points": [{}] * 4321}):
            status, body = post(payload)
            self.assertEqual(status, 400)
            self.assertFalse(body["ok"])
