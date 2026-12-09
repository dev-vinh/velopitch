package com.velopitch.common.error;

import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;

@Getter
@RequiredArgsConstructor
public enum ErrorCode {
    VALIDATION_ERROR(HttpStatus.BAD_REQUEST, "Dữ liệu đầu vào không hợp lệ."),
    UNAUTHENTICATED(HttpStatus.UNAUTHORIZED, "Bạn cần đăng nhập để thực hiện thao tác này."),
    TOKEN_EXPIRED(HttpStatus.UNAUTHORIZED, "Phiên đăng nhập đã hết hạn."),
    FORBIDDEN(HttpStatus.FORBIDDEN, "Bạn không có quyền thực hiện thao tác này."),
    ACCOUNT_LOCKED(HttpStatus.FORBIDDEN, "Tài khoản của bạn đang bị tạm khóa."),
    OWNER_NOT_APPROVED(HttpStatus.FORBIDDEN, "Tài khoản chủ sân chưa được duyệt."),
    NOT_FOUND(HttpStatus.NOT_FOUND, "Không tìm thấy tài nguyên yêu cầu."),
    EMAIL_ALREADY_EXISTS(HttpStatus.CONFLICT, "Email này đã được đăng ký."),
    SLOT_NOT_AVAILABLE(HttpStatus.CONFLICT, "Khung giờ này vừa có người giữ chỗ."),
    MATCH_NOT_OPEN(HttpStatus.CONFLICT, "Kèo này không còn ở trạng thái tìm đối."),
    MATCH_ALREADY_TAKEN(HttpStatus.CONFLICT, "Kèo này vừa có đội khác nhận."),
    DEPOSIT_ALREADY_PAID(HttpStatus.CONFLICT, "Khoản cọc này đã được thanh toán."),
    CANCEL_TOO_LATE(HttpStatus.UNPROCESSABLE_ENTITY, "Không thể hủy kèo trong vòng 4 giờ trước giờ đá."),
    DEPOSIT_EXPIRED(HttpStatus.UNPROCESSABLE_ENTITY, "Đã quá thời hạn cọc 15 phút."),
    INSUFFICIENT_POINTS(HttpStatus.UNPROCESSABLE_ENTITY, "Điểm khả dụng của chủ sân không đủ."),
    INSUFFICIENT_WALLET(HttpStatus.UNPROCESSABLE_ENTITY, "Số dư ví không đủ để thanh toán."),
    REPORT_WINDOW_CLOSED(HttpStatus.UNPROCESSABLE_ENTITY, "Đã quá 20 phút sau giờ kết thúc trận để báo vắng."),
    INVALID_SPLIT(HttpStatus.UNPROCESSABLE_ENTITY, "Tỷ lệ chia tiền sân không hợp lệ."),
    RATE_LIMITED(HttpStatus.TOO_MANY_REQUESTS, "Bạn gửi quá nhiều yêu cầu, vui lòng thử lại sau."),
    INTERNAL_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "Lỗi hệ thống, vui lòng thử lại sau.");

    private final HttpStatus httpStatus;
    private final String defaultMessage;
}
