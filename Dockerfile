# Stage 1: Build Go binaries (server & data generator)
FROM golang:1.26-alpine AS builder

WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download

COPY cmd ./cmd
COPY internal ./internal

RUN CGO_ENABLED=0 GOOS=linux go build -o /out/siakad-server ./cmd/server
RUN CGO_ENABLED=0 GOOS=linux go build -o /out/siakad-generate ./cmd/generate

# Stage 2: Minimal runtime image
FROM alpine:3.21

WORKDIR /app
RUN apk add --no-cache ca-certificates tzdata

COPY --from=builder /out/siakad-server /app/siakad-server
COPY --from=builder /out/siakad-generate /app/siakad-generate
COPY web ./web

EXPOSE 8080
CMD ["/app/siakad-server"]
