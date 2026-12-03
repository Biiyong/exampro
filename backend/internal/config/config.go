package config

import (
	"fmt"
	"os"
)

type Config struct {
	Port              string
	DatabaseURL       string
	JWTSecret         string
	JWTRefreshSecret  string
	BootstrapAdminUser string
	BootstrapAdminPass string
	BootstrapAdminEmail string
}

func LoadConfig() *Config {
	dbHost := getEnv("DB_HOST", "localhost")
	dbPort := getEnv("DB_PORT", "5432")
	dbUser := getEnv("DB_USER", "exampro_user")
	dbPassword := getEnv("DB_PASSWORD", "exampro_password")
	dbName := getEnv("DB_NAME", "exampro_db")
	dbSSL := getEnv("DB_SSLMODE", "disable")

	dbURL := fmt.Sprintf("postgres://%s:%s@%s:%s/%s?sslmode=%s",
		dbUser, dbPassword, dbHost, dbPort, dbName, dbSSL)

	return &Config{
		Port:               getEnv("SERVER_PORT", "8080"),
		DatabaseURL:        dbURL,
		JWTSecret:          getEnv("JWT_SECRET", "super-secret-jwt-key-smk46-exampro-2026"),
		JWTRefreshSecret:   getEnv("JWT_REFRESH_SECRET", "super-secret-refresh-key-smk46-exampro-2026"),
		BootstrapAdminUser: getEnv("BOOTSTRAP_ADMIN_USERNAME", "admin"),
		BootstrapAdminPass: getEnv("BOOTSTRAP_ADMIN_PASSWORD", "AdminSMK46!2026"),
		BootstrapAdminEmail: getEnv("BOOTSTRAP_ADMIN_EMAIL", "admin@smkn46jkt.sch.id"),
	}
}

func getEnv(key, defaultVal string) string {
	if val := os.Getenv(key); val != "" {
		return val
	}
	return defaultVal
}
