import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  vus: 20,
  duration: "2m",
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<2000"],
  },
};

export default function () {
  const payload = JSON.stringify({ prompt: "Summarize observability best practices" });
  const params = {
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${__ENV.JWT_TOKEN}`,
    },
  };

  const response = http.post(`${__ENV.API_URL}/v1/chat/stream`, payload, params);
  check(response, { "status is 200": (r) => r.status === 200 });
  sleep(1);
}
