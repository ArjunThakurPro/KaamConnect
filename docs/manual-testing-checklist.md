# Manual Testing Checklist

## Authentication

- [ ] Customer registration and email confirmation
- [ ] Worker registration and worker role assignment
- [ ] Login with customer-only account
- [ ] Login with worker account
- [ ] Login with account containing customer and worker roles
- [ ] Login with admin account
- [ ] Logout from customer, worker and admin dashboards
- [ ] Forgot password, email link, reset password, and expired-link handling
- [ ] Multi-role customer/worker mode switching
- [ ] Unauthorized redirect returns to the signed-in role's dashboard

## Customer workflow

- [ ] Update profile with valid and invalid phone numbers
- [ ] Add, edit, and remove an address; verify coordinates clear after reload
- [ ] Save a manually selected location without GPS permission
- [ ] Select GPS location; deny permission and verify a helpful message
- [ ] Search workers by service, city, locality, and PIN
- [ ] Apply rating, experience, availability, and price filters
- [ ] View worker details and add/remove favourites
- [ ] Select date and slot; reject past dates and unavailable slots
- [ ] Confirm booking, track status, and cancel pending/accepted booking
- [ ] Chat with the assigned worker and receive notifications
- [ ] Mark one/all notifications read; retry after network failure
- [ ] Review completed booking once with rating 1–5

## Worker Search

- [ ] No registered workers
- [ ] No approved workers
- [ ] Approved worker without service
- [ ] Approved worker with service but no area
- [ ] Matching city and PIN code
- [ ] Missing coordinates with locality fallback
- [ ] Database permission error

## Worker workflow

- [ ] Register worker and verify initial status is pending
- [ ] Update profile, prices, experience, radius, and photo
- [ ] Add/remove service and service area with GPS and manual map selection
- [ ] Save normal, overnight, and closed-day availability
- [ ] Add/remove holiday and verify slot results
- [ ] Receive, accept, and reject job requests
- [ ] Start and complete accepted work
- [ ] Select exactly one of the two payment receipt responses
- [ ] Confirm pending notification is not duplicated on retry
- [ ] View reviews and notifications; logout

## Booking

- [ ] Create booking in availability slot
- [ ] Reject duplicate overlapping slot
- [ ] Worker accept
- [ ] Worker reject
- [ ] Worker start work
- [ ] Worker complete work
- [ ] Customer cancel pending or accepted booking
- [ ] Cancelled slot becomes available
- [ ] Customer submits one review

## Admin workflow

- [ ] Load dashboard and analytics
- [ ] Manage customers and workers
- [ ] Approve/reject verification and confirm audit record
- [ ] Manage service categories
- [ ] Monitor bookings and resolve complaints
- [ ] Create notifications/announcement drafts without accidental sending
- [ ] Confirm admin-only actions fail for non-admin accounts

## Responsive Layout

Test 320, 375, 425, 768, 1024, 1440 and 1920 pixel widths on customer,
worker, and admin pages.

## Accessibility and stability

- [ ] Complete primary forms and navigation using only a keyboard
- [ ] Confirm visible labels, focus state, and touch targets
- [ ] Review Hindi text for clipping or encoding issues
- [ ] Confirm retry buttons recover from network interruptions
- [ ] Confirm no horizontal scrolling at each required width
