"""Unit tests for the sliding-window rate limiter."""

from app.core.rate_limit import SlidingWindowRateLimiter


def test_rate_limiter_enforces_limit_and_resets() -> None:
    limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=60)

    allowed_1, rem_1, _ = limiter.check("client-1")
    allowed_2, rem_2, _ = limiter.check("client-1")
    allowed_3, rem_3, retry_after = limiter.check("client-1")

    assert (allowed_1, rem_1) == (True, 1)
    assert (allowed_2, rem_2) == (True, 0)
    assert (allowed_3, rem_3) == (False, 0)
    assert retry_after >= 1

    # Independent client key is unaffected
    allowed_other, rem_other, _ = limiter.check("client-2")
    assert (allowed_other, rem_other) == (True, 1)

    limiter.reset()
    allowed_after_reset, _, _ = limiter.check("client-1")
    assert allowed_after_reset is True
