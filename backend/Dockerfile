FROM maven:3.9-eclipse-temurin-21-alpine AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -B dependency:go-offline
COPY src ./src
RUN mvn -B clean package -DskipTests

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S velopitch && adduser -S velopitch -G velopitch
COPY --from=build /app/target/*.jar app.jar
USER velopitch
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --retries=3   CMD wget -qO- http://localhost:8080/actuator/health || exit 1
ENTRYPOINT ["java", "-XX:+UseZGC", "-Duser.timezone=UTC", "-jar", "app.jar"]
