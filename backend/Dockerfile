# Build stage
FROM golang:1.22-alpine AS builder

WORKDIR /app
COPY go.mod ./
RUN go mod download || true

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o /exampro-api ./cmd/api/main.go

# Production stage
FROM alpine:3.19

WORKDIR /app
RUN apk --no-cache add ca-certificates tzdata
ENV TZ=Asia/Jakarta

COPY --from=builder /exampro-api /app/exampro-api
EXPOSE 8080

CMD ["/app/exampro-api"]
