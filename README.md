# VeloPitch (`velopitch`) – Nền tảng hẹn kèo & đặt sân bóng đá (TP.HCM)

Khung mã nguồn khởi tạo **Giai đoạn 1 (MVP chạy tiền thật)** theo kiến trúc Modular Monolith:
- **Backend:** Java 21, Spring Boot 3.4, Hibernate/JPA, PostgreSQL 16 (Flyway), Redis 7 (Redisson + ShedLock), Spring Security JWT, OpenAPI.
- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, TanStack Query, React Router.
- **Hạ tầng:** Docker Compose, Nginx + Certbot (Let's Encrypt), GitHub Actions CI/CD.

## 1. Khởi tạo GitHub Repository

```bash
cd velopitch
git init -b main
cp .env.example .env
git add .
git commit -m "chore: bootstrap phase 1 modular monolith, flyway schema and ci/cd"
git remote add origin git@github.com:<org>/velopitch.git
git push -u origin main
git checkout -b develop
git push -u origin develop
```

Cấu hình **GitHub Repository Secrets** (cho `deploy.yml`):
- `VPS_HOST`: IP tĩnh của VPS
- `VPS_USER`: user deploy (không dùng root)
- `VPS_SSH_KEY`: private key SSH

## 2. Chạy môi trường Local Dev

### Bước 1: Bật PostgreSQL 16, Redis 7 và Mailpit
```bash
docker compose -f deploy/docker-compose.dev.yml up -d
```
- PostgreSQL: `localhost:5432` (`velopitch` / `velopitch_secret_change_me`)
- Redis: `localhost:6379` (`redis_secret_change_me`)
- Mailpit UI (xem email test): http://localhost:8025

### Bước 2: Chạy Backend (Spring Boot)
```bash
cd backend
mvn spring-boot:run
```
- API: http://localhost:8080/api/v1
- Swagger UI: http://localhost:8080/swagger-ui.html
- Health check: http://localhost:8080/actuator/health
- Flyway tự động chạy `V1__init_schema.sql` và `V2__seed_defaults.sql` (bao gồm `penalty.owner_share_percent = 0` và tài khoản admin dev `admin@velopitch.vn` / `Admin@123456`).

### Bước 3: Chạy Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
- Web: http://localhost:5173 (tự proxy `/api` sang `localhost:8080`).

## 3. Phạm vi Giai đoạn 1 vs Giai đoạn 2
- **Giai đoạn 1 (~4 sprint):** Tài khoản & đội bóng, sân & slot, đọc Google Sheet (1 chiều), tạo/nhận kèo, cọc VietQR (PayOS) & webhook idempotent, ví & sổ cái ghi sổ kép, hủy/phạt (`penalty.owner_share_percent`), điểm chủ sân, admin cơ bản, deploy VPS.
- **Giai đoạn 2:** Ghi ngược Google Sheet hai chiều đầy đủ, Agent Blog tự động (Thymeleaf SSR), Agent Tìm kèo MCP (`/mcp`, `/mcp/chu-san`, `.mcpb`), báo cáo đối soát đầy đủ.
