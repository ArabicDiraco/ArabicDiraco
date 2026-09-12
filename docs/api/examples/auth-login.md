# API Example: Authentication & Login

### Request
```http
POST /api/v1/auth/login HTTP/1.1
Host: api.w1.com
Content-Type: application/json

{
  "email": "listener@w1.com",
  "password": "W1Platform2025!"
}
```

### Response
```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "48b16c80c2134371bfbe5530a6125026",
  "expiresAtUtc": "2026-09-12T17:15:00Z",
  "user": {
    "id": "21ec2020-3aea-4069-a2dd-08002b30309d",
    "email": "listener@w1.com",
    "displayName": "David Miller",
    "role": "User"
  }
}
```
