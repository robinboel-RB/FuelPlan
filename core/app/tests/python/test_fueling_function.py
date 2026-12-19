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
    def payload(self, duration=1):
        return {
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
                for minute in range(1, duration + 1)
            ],
            "carb_trigger_size_g": 30,
        }

    def test_vercel_handler_shape_for_phone_adapter(self):
        status, body = post(self.payload(180))
        self.assertEqual(status, 200)
        self.assertTrue(body["ok"])
        self.assertEqual(len(body["result"]["timeline"]), 180)
        self.assertGreater(body["result"]["total_kcal"], 0)
        result = body["result"]
        self.assertAlmostEqual(result["gross_kcal"], result["total_kcal"] + result["resting_kcal"])
        self.assertAlmostEqual(result["total_fat_burned_g"], result["timeline"][-1]["cumulative_fat_g"])

    def test_omitted_and_null_measurements_do_not_invent_body_composition_or_fitness(self):
        for omit in (True, False):
            payload = self.payload()
            for name in ("body_fat_pct", "vo2max"):
                if omit:
                    del payload["user"][name]
                else:
                    payload["user"][name] = None
            status, body = post(payload)
            self.assertEqual(status, 200)
            result = body["result"]
            self.assertEqual(result["derived"]["bmr_active"], 1700)
            self.assertIsNone(result["derived"]["carb_storage_g"])
            self.assertIsNone(result["timeline"][0]["carb_reservoir_with_eating_g"])
            self.assertAlmostEqual(result["timeline"][0]["keytel_kj_min"], 52.3893)

    def test_rejects_fractional_minutes_gaps_and_nonfinite_values(self):
        for field, value in [("minute", 1.5), ("minute", 3), ("heart_rate", "nan"),
                             ("temperature_c", 10 ** 320), ("slope", True)]:
            payload = self.payload(2)
            payload["session_points"][1][field] = value
            status, body = post(payload)
            self.assertEqual(status, 400)
            self.assertFalse(body["ok"])

    def test_rejects_oversized_or_invalid_input_before_calculation(self):
        for payload in ([], {"user": {}, "session_points": [{}] * 4321}):
            status, body = post(payload)
            self.assertEqual(status, 400)
            self.assertFalse(body["ok"])
