# Gói bàn giao cho agent local — Bình Minh Giới

Người dùng đã chơi thử vertical slice và phản hồi: **"ui không ổn lắm"**, muốn chuẩn bị bộ items và prompt để agent ở local làm tiếp. Gói này gồm:

- `PROMPT-AGENT-LOCAL.md` — prompt đầy đủ: bối cảnh, quyết định đã chốt, bộ items, trạng thái slice, nhiệm vụ P0 làm lại UI/UX + nâng đồ họa, chuẩn báo cáo/nghiệm thu. **Đưa file này cho agent local đầu tiên.**
- `CHUAN-PHONG-CACH-B-PAINTED.md` — chuẩn phong cách B painted ấm chiều đã chốt.
- `SPEC-GAMEPLAY-CLASS.md` — spec gameplay/class kiểu AQW, tên/lore gốc.
- `mau-*.webp` (9 ảnh) — mẫu phong cách, nhân vật tách lớp, 1 base 3 giáp, animation hero/boss, map phòng + 5 lớp parallax. Concept sheet, chưa phải part production.
- `items/` — catalog gốc 100.000 món: `items.json`, `items.csv`, `catalog.html` (tìm/lọc offline), `generate_items.py`, `README-ITEMS.md`.
- `vertical-slice/binh-minh-gioi-vertical-slice.html` — bản chơi thử local hiện tại (UI chưa đạt, là điểm xuất phát để sửa).

Giới hạn giữ nguyên khi bàn giao: items là biến thể template + palette (2.520 template), không phải 100.000 hình vẽ tay; 1.000 class là khung dữ liệu; art slice vẽ bằng code; online chưa làm; boss phase 2 và quest 8 lính chưa kiểm chứng bằng chơi thật.
