package com.smartfleet.smartfleet.exception;

import com.smartfleet.smartfleet.dto.ErrorResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authorization.AuthorizationDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<ErrorResponse> handleBusiness(BusinessException ex) {
        ErrorResponse error = new ErrorResponse(
            ex.getCode(), ex.getMessage(), ex.getHttpStatus(), LocalDateTime.now());
        return new ResponseEntity<>(error, HttpStatus.valueOf(ex.getHttpStatus()));
    }

    /**
     * Conflit d'affectation (anti-overbooking) : 409 + detail des missions en
     * conflit et engins alternatifs, pour que le frontend guide l'utilisateur.
     */
    @ExceptionHandler(ConflictException.class)
    public ResponseEntity<Map<String, Object>> handleConflict(ConflictException ex) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("code", ex.getCode());
        body.put("message", ex.getMessage());
        body.put("status", 409);
        body.put("timestamp", LocalDateTime.now().toString());
        body.put("conflicts", ex.getConflicts());
        body.put("alternatives", ex.getAlternatives());
        return new ResponseEntity<>(body, HttpStatus.CONFLICT);
    }

    /**
     * Autorisation refusee -> 403 (et non 500 comme auparavant, ni 401 :
     * le frontend doit pouvoir distinguer "session expiree" de "acces interdit").
     */
    @ExceptionHandler({AccessDeniedException.class, AuthorizationDeniedException.class})
    public ResponseEntity<ErrorResponse> handleAccessDenied(Exception ex) {
        ErrorResponse error = new ErrorResponse(
            "FORBIDDEN",
            "Vous n'avez pas les droits necessaires pour cette action.",
            403, LocalDateTime.now());
        return new ResponseEntity<>(error, HttpStatus.FORBIDDEN);
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ErrorResponse> handleAuthentication(AuthenticationException ex) {
        ErrorResponse error = new ErrorResponse(
            "UNAUTHENTICATED", "Authentification requise.", 401, LocalDateTime.now());
        return new ResponseEntity<>(error, HttpStatus.UNAUTHORIZED);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErrorResponse> handleValidation(MethodArgumentNotValidException ex) {
        String message = ex.getBindingResult().getAllErrors().stream()
            .map(e -> {
                String field = e instanceof org.springframework.validation.FieldError fe
                    ? fe.getField() + " : " : "";
                return field + e.getDefaultMessage();
            })
            .findFirst()
            .orElse("Validation echouee");

        ErrorResponse error = new ErrorResponse(
            "VALIDATION_ERROR", message, 400, LocalDateTime.now());
        return new ResponseEntity<>(error, HttpStatus.BAD_REQUEST);
    }

    /**
     * Corps de requête illisible : JSON mal formé, valeur hors énumération
     * (« ownership »: « LOUE »), date au mauvais format, encodage invalide.
     *
     * C'est une erreur du client, pas du serveur : sans ce traitement elle
     * tombait dans le cas général et répondait 500, ce qui la faisait passer
     * pour une panne et masquait la saisie à corriger.
     */
    @ExceptionHandler(org.springframework.http.converter.HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> handleUnreadable(
        org.springframework.http.converter.HttpMessageNotReadableException ex
    ) {
        log.debug("Corps de requete illisible", ex);
        ErrorResponse error = new ErrorResponse(
            "MALFORMED_REQUEST",
            "Requête illisible : un champ a un format ou une valeur non reconnus.",
            400, LocalDateTime.now());
        return new ResponseEntity<>(error, HttpStatus.BAD_REQUEST);
    }

    /**
     * Paramètre d'adresse au mauvais format (« ?from=demain » au lieu d'une
     * date) : erreur du client, à corriger, et non panne du serveur.
     */
    @ExceptionHandler(org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ErrorResponse> handleTypeMismatch(
        org.springframework.web.method.annotation.MethodArgumentTypeMismatchException ex
    ) {
        ErrorResponse error = new ErrorResponse(
            "INVALID_PARAMETER",
            "Paramètre « " + ex.getName() + " » invalide.",
            400, LocalDateTime.now());
        return new ResponseEntity<>(error, HttpStatus.BAD_REQUEST);
    }

    /** Un paramètre obligatoire manque : c'est la demande qui est incomplète, pas le serveur. */
    @ExceptionHandler(org.springframework.web.bind.MissingServletRequestParameterException.class)
    public ResponseEntity<ErrorResponse> handleMissingParameter(
            org.springframework.web.bind.MissingServletRequestParameterException ex) {
        ErrorResponse error = new ErrorResponse("MISSING_PARAMETER",
            "Paramètre obligatoire manquant : " + ex.getParameterName(), 400, LocalDateTime.now());
        return new ResponseEntity<>(error, HttpStatus.BAD_REQUEST);
    }

    /**
     * Deux enregistrements simultanés se sont gênés : verrou non obtenu, ou
     * même valeur unique prise au même instant (par exemple deux missions
     * créées ensemble sur des engins différents reçoivent le même numéro).
     * La demande peut être refaite ; une erreur 500 laissait croire à une panne.
     */
    @ExceptionHandler(org.springframework.dao.ConcurrencyFailureException.class)
    public ResponseEntity<ErrorResponse> handleConcurrentWrite(Exception ex) {
        log.warn("Ecriture refusee (conflit de donnees) : {}", ex.getMessage());
        ErrorResponse error = new ErrorResponse("CONCURRENT_UPDATE",
            "Un autre enregistrement a eu lieu au même moment. Rechargez la page et réessayez.",
            409, LocalDateTime.now());
        return new ResponseEntity<>(error, HttpStatus.CONFLICT);
    }

    /**
     * Seule une valeur unique déjà prise (SQLState 23505) vient de deux
     * enregistrements simultanés. Les autres contraintes (valeur non permise,
     * référence absente) signalent un défaut du serveur ou de la base : les
     * présenter comme un conflit à refaire le cachait. C'est ainsi qu'une base
     * en retard sur le code a refusé le rôle DG en répondant « réessayez ».
     */
    @ExceptionHandler(org.springframework.dao.DataIntegrityViolationException.class)
    public ResponseEntity<ErrorResponse> handleIntegrityViolation(
            org.springframework.dao.DataIntegrityViolationException ex) {
        if (isUniqueViolation(ex)) {
            return handleConcurrentWrite(ex);
        }
        log.error("Ecriture refusee par une contrainte de la base", ex);
        ErrorResponse error = new ErrorResponse(
            "INTERNAL_ERROR", "Erreur interne du serveur", 500, LocalDateTime.now());
        return new ResponseEntity<>(error, HttpStatus.INTERNAL_SERVER_ERROR);
    }

    private static boolean isUniqueViolation(Throwable ex) {
        for (Throwable cause = ex; cause != null; cause = cause.getCause()) {
            if (cause instanceof org.springframework.dao.DuplicateKeyException) {
                return true;
            }
            if (cause instanceof java.sql.SQLException sql && "23505".equals(sql.getSQLState())) {
                return true;
            }
            if (cause == cause.getCause()) {
                break;
            }
        }
        return false;
    }

    /** Fichier joint au-delà de la limite de application.yml. */
    @ExceptionHandler(org.springframework.web.multipart.MaxUploadSizeExceededException.class)
    public ResponseEntity<ErrorResponse> handleTooLarge(Exception ex) {
        ErrorResponse error = new ErrorResponse(
            "FILE_TOO_LARGE", "Le fichier dépasse 5 Mo.", 413, LocalDateTime.now());
        return ResponseEntity.status(413).body(error);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleGeneral(Exception ex) {
        // Trace cote serveur, message generique cote client (pas de fuite d'info).
        log.error("Erreur non geree", ex);
        ErrorResponse error = new ErrorResponse(
            "INTERNAL_ERROR", "Erreur interne du serveur", 500, LocalDateTime.now());
        return new ResponseEntity<>(error, HttpStatus.INTERNAL_SERVER_ERROR);
    }
}
