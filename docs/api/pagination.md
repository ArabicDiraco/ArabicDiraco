# API Pagination, Filtering & Sorting

## Pagination
All collection endpoints support `page` and `pageSize` parameters (maximum pageSize = 100).
```http
GET /api/v1/news?page=2&pageSize=50 HTTP/1.1
```
Response format:
```json
{
  "total": 350,
  "page": 2,
  "pageSize": 50,
  "items": [ ... ]
}
```

## Filtering
Filters must match validated criteria. Unrecognized or dangerous query characters are rejected.
```http
GET /api/v1/creators?query=tech&isVerifiedOnly=true HTTP/1.1
```

## Sorting
Only explicitly whitelisted sort keys are accepted (`recent`, `popular`, `alpha`). Raw SQL sorting expressions are rejected.
