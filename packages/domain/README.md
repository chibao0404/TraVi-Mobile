# Domain

API và worker dùng package này cho các use case chung khi bắt đầu triển khai nghiệp vụ. Domain giữ các bất biến giá, tồn, owner và revision. Prisma và adapter được cung cấp qua transaction port. Các slice nghiệp vụ chờ duyệt SL00.
