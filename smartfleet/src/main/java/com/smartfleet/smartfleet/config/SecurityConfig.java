package com.smartfleet.smartfleet.config;

import com.smartfleet.smartfleet.security.TokenAuthFilter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;
import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity(prePostEnabled = true)
public class SecurityConfig {

    private final TokenAuthFilter tokenAuthFilter;

    public SecurityConfig(TokenAuthFilter tokenAuthFilter) {
        this.tokenAuthFilter = tokenAuthFilter;
    }

    @Value("${app.cors.allowed-origins:http://localhost:5173}")
    private String allowedOrigins;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BoundedBCryptPasswordEncoder();
    }

    /**
     * BCrypt ne lit que 72 octets : au-delà, Spring refuse de chiffrer et
     * l'API répondait 500. Un mot de passe trop long reçoit ici un 400, et une
     * connexion avec un tel mot de passe un simple refus.
     */
    static final class BoundedBCryptPasswordEncoder implements PasswordEncoder {
        static final int MAX_BYTES = 72;
        private final BCryptPasswordEncoder bcrypt = new BCryptPasswordEncoder();

        @Override
        public String encode(CharSequence raw) {
            if (raw != null && tooLong(raw)) {
                throw new com.smartfleet.smartfleet.exception.BusinessException("PASSWORD_TOO_LONG",
                    "Mot de passe trop long : 72 caractères au plus (moins avec des accents).", 400);
            }
            return bcrypt.encode(raw);
        }

        @Override
        public boolean matches(CharSequence raw, String encoded) {
            return raw != null && !tooLong(raw) && bcrypt.matches(raw, encoded);
        }

        @Override
        public boolean upgradeEncoding(String encoded) {
            return bcrypt.upgradeEncoding(encoded);
        }

        private static boolean tooLong(CharSequence raw) {
            return raw.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8).length > MAX_BYTES;
        }
    }

    /**
     * Origines autorisees a appeler l'API.
     *
     * Les motifs sont utilises plutot que les origines exactes parce que
     * l'hebergeur du frontend attribue un domaine different a chaque
     * deploiement de previsualisation (https://smartfleet-xyz123.vercel.app) :
     * une liste d'origines exactes n'autoriserait que la production et ferait
     * echouer chaque previsualisation sur une erreur CORS.
     *
     * Le caractere generique reste borne a un domaine declare : il n'ouvre pas
     * l'API a n'importe quelle origine.
     */
    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOriginPatterns(
            Arrays.stream(allowedOrigins.split(","))
                .map(String::trim)
                .filter(origin -> !origin.isEmpty())
                .toList()
        );
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    /**
     * Regles d'acces. Volontairement minimalistes ici : l'autorisation fine est
     * portee par les @PreAuthorize des controleurs, qui sont la source unique de
     * verite. Auparavant les deux se contredisaient (ex. GET /api/vehicles etait
     * interdit au CONDUCTEUR ici mais autorise sur le controleur), ce qui
     * produisait des 401 sur des routes pourtant legitimes.
     */
    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .csrf(csrf -> csrf.disable())
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/api/auth/login", "/api/auth/register", "/api/auth/options").permitAll()
                // Traccar n'a pas de session : GpsService vérifie son jeton.
                .requestMatchers(org.springframework.http.HttpMethod.POST, "/api/gps/positions").permitAll()
                .requestMatchers("/actuator/health", "/actuator/health/**").permitAll()
                .requestMatchers(org.springframework.http.HttpMethod.OPTIONS, "/**").permitAll()
                .anyRequest().authenticated()
            )
            /*
             * 401 quand on n'est pas authentifie, 403 quand on l'est sans avoir
             * le droit. Sans point d'entree explicite, Spring repondait 403 dans
             * les deux cas : le client, qui ne redirige que sur 401, laissait
             * alors l'utilisateur devant « vous n'avez pas les droits » au lieu
             * de le ramener a l'ecran de connexion — y compris apres une simple
             * expiration de jeton.
             */
            .exceptionHandling(ex -> ex
                .authenticationEntryPoint((request, response, authException) ->
                    writeError(response, 401, "UNAUTHENTICATED",
                        "Session expiree ou absente, veuillez vous reconnecter."))
                .accessDeniedHandler((request, response, deniedException) ->
                    writeError(response, 403, "FORBIDDEN",
                        "Vous n'avez pas les droits necessaires pour cette action."))
            )
            .addFilterBefore(tokenAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    /**
     * Corps d'erreur au meme format que celui du GlobalExceptionHandler : le
     * client lit `code` et `message`, il ne doit pas avoir a distinguer les
     * erreurs levees par la securite de celles levees par les controleurs.
     */
    private static void writeError(jakarta.servlet.http.HttpServletResponse response,
                                   int status, String code, String message) throws java.io.IOException {
        response.setStatus(status);
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write(
            "{\"code\":\"" + code + "\","
                + "\"message\":\"" + message + "\","
                + "\"status\":" + status + "}"
        );
    }
}
