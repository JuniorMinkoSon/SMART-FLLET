package com.smartfleet.smartfleet.service;

import com.smartfleet.smartfleet.dto.VehicleDocumentDtos;
import com.smartfleet.smartfleet.entity.AuditEventType;
import com.smartfleet.smartfleet.entity.Vehicle;
import com.smartfleet.smartfleet.entity.VehicleDocument;
import com.smartfleet.smartfleet.entity.VehicleDocumentFile;
import com.smartfleet.smartfleet.entity.VehicleDocumentStatus;
import com.smartfleet.smartfleet.entity.VehicleDocumentType;
import com.smartfleet.smartfleet.exception.BusinessException;
import com.smartfleet.smartfleet.repository.UserRepository;
import com.smartfleet.smartfleet.repository.VehicleDocumentFileRepository;
import com.smartfleet.smartfleet.repository.VehicleDocumentRepository;
import com.smartfleet.smartfleet.repository.VehicleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/** Documents administratifs des engins : saisie, fichier joint, validité. */
@Service
@RequiredArgsConstructor
@Transactional
public class VehicleDocumentService {

    public static final int MAX_FILE_BYTES = 5 * 1024 * 1024;

    /** Fichier joint : nom d'origine et contenu. */
    public record Upload(String name, byte[] content) {
    }

    /** Fichier à télécharger. */
    public record Download(String name, String type, byte[] content) {
    }

    private final VehicleDocumentRepository documentRepository;
    private final VehicleDocumentFileRepository fileRepository;
    private final VehicleRepository vehicleRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    /** @param upload fichier joint, ou null */
    public VehicleDocumentDtos.Response add(VehicleDocumentDtos.CreateRequest request, Upload upload, String actorId) {
        Vehicle vehicle = vehicleRepository.findById(request.getVehicleId())
            .orElseThrow(() -> new BusinessException("VEHICLE_NOT_FOUND", "Véhicule non trouvé", 404));
        VehicleDocumentType type = request.getType();
        String label = Labels.clean(request.getLabel());
        if (type == VehicleDocumentType.AUTRE && label == null) {
            throw new BusinessException("LABEL_REQUIRED", "Précisez de quel document il s'agit.", 400);
        }
        if (type.isExpiryRequired() && request.getExpiryDate() == null) {
            throw new BusinessException("EXPIRY_REQUIRED",
                type.getLabel() + " : la date d'échéance est obligatoire, c'est elle qui déclenche l'alerte.", 400);
        }
        if (request.getIssueDate() != null && request.getExpiryDate() != null
            && request.getExpiryDate().isBefore(request.getIssueDate())) {
            throw new BusinessException("INVALID_PERIOD", "L'échéance précède la date d'émission.", 400);
        }
        String title = type == VehicleDocumentType.AUTRE ? label : type.getLabel();
        if (documentRepository.findByVehicle_Id(vehicle.getId()).stream().anyMatch(d -> d.getType() == type
            && Labels.key(d.title()).equals(Labels.key(title))
            && Labels.key(d.getReference()).equals(Labels.key(request.getReference()))
            && Objects.equals(d.getExpiryDate(), request.getExpiryDate()))) {
            throw new BusinessException("DOCUMENT_EXISTS",
                title + " : ce document est déjà enregistré pour l'engin " + vehicle.getCode() + ".", 409);
        }
        String fileType = upload == null ? null : checkedType(upload.content());

        VehicleDocument saved = documentRepository.save(VehicleDocument.builder()
            .vehicle(vehicle)
            .type(type)
            .label(type == VehicleDocumentType.AUTRE ? label : null)
            .reference(Labels.clean(request.getReference()))
            .issuer(Labels.clean(request.getIssuer()))
            .issueDate(request.getIssueDate())
            .expiryDate(request.getExpiryDate())
            .fileName(upload == null ? null : cleanName(upload.name(), fileType))
            .fileType(fileType)
            .fileSize(upload == null ? null : upload.content().length)
            .createdBy(actorId == null ? null : userRepository.findById(actorId).orElse(null))
            .build());
        if (upload != null) {
            fileRepository.save(new VehicleDocumentFile(saved, upload.content()));
        }
        auditService.log(actorId, AuditEventType.DOCUMENT_ADDED, "Vehicle", vehicle.getId(), describe(saved));

        return VehicleDocumentDtos.Response.from(saved, statuses(vehicle.getId()).get(saved.getId()));
    }

    /** Documents d'un engin : ceux en vigueur d'abord, puis par échéance. */
    @Transactional(readOnly = true)
    public List<VehicleDocumentDtos.Response> list(String vehicleId) {
        Map<String, VehicleDocumentStatus> statuses = statuses(vehicleId);
        return documentRepository.findByVehicle_Id(vehicleId).stream()
            .sorted(Comparator
                .comparing((VehicleDocument d) -> statuses.get(d.getId()) == VehicleDocumentStatus.REMPLACE)
                .thenComparing(VehicleDocument::getExpiryDate, Comparator.nullsLast(Comparator.naturalOrder()))
                .thenComparing(VehicleDocument::getCreatedAt))
            .map(d -> VehicleDocumentDtos.Response.from(d, statuses.get(d.getId())))
            .toList();
    }

    @Transactional(readOnly = true)
    public Download download(String id) {
        VehicleDocument document = find(id);
        VehicleDocumentFile file = fileRepository.findById(id)
            .orElseThrow(() -> new BusinessException("FILE_NOT_FOUND", "Aucun fichier joint à ce document.", 404));
        return new Download(document.getFileName(), document.getFileType(), file.getContent());
    }

    /** Retire une saisie erronée, fichier compris ; le journal garde la trace du document. */
    public void delete(String id, String actorId) {
        VehicleDocument document = find(id);
        fileRepository.findById(id).ifPresent(fileRepository::delete);
        documentRepository.delete(document);
        auditService.log(actorId, AuditEventType.DOCUMENT_DELETED, "Vehicle", document.getVehicle().getId(),
            "Supprimé : " + describe(document));
    }

    private VehicleDocument find(String id) {
        return documentRepository.findById(id)
            .orElseThrow(() -> new BusinessException("DOCUMENT_NOT_FOUND", "Document introuvable", 404));
    }

    private Map<String, VehicleDocumentStatus> statuses(String vehicleId) {
        return VehicleDocumentRules.statuses(documentRepository.findByVehicle_Id(vehicleId), LocalDate.now());
    }

    /**
     * Type réel du fichier, lu dans ses premiers octets : l'extension et le type
     * annoncés par le navigateur se falsifient, et le fichier sera ouvert par
     * d'autres utilisateurs.
     */
    private static String checkedType(byte[] content) {
        if (content.length > MAX_FILE_BYTES) {
            throw new BusinessException("FILE_TOO_LARGE", "Le fichier dépasse 5 Mo.", 413);
        }
        if (startsWith(content, '%', 'P', 'D', 'F', '-')) return "application/pdf";
        if (startsWith(content, 0xFF, 0xD8, 0xFF)) return "image/jpeg";
        if (startsWith(content, 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A)) return "image/png";
        throw new BusinessException("FILE_TYPE_NOT_ALLOWED", "Fichier refusé : joignez un PDF, un JPEG ou un PNG.", 400);
    }

    private static boolean startsWith(byte[] content, int... signature) {
        if (content.length < signature.length) return false;
        for (int i = 0; i < signature.length; i++) {
            if ((content[i] & 0xFF) != signature[i]) return false;
        }
        return true;
    }

    /** Nom sans chemin ni caractère de contrôle, avec l'extension du type réel. */
    private static String cleanName(String name, String type) {
        String extension = switch (type) {
            case "application/pdf" -> ".pdf";
            case "image/png" -> ".png";
            default -> ".jpg";
        };
        String base = name == null ? "" : name.substring(Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\')) + 1)
            .replaceAll("[\\p{Cntrl}\"<>:|?*]", "").replaceFirst("\\.[A-Za-z0-9]{1,5}$", "").trim();
        if (base.isEmpty()) base = "document";
        return base.substring(0, Math.min(base.length(), 200)) + extension;
    }

    private static String describe(VehicleDocument d) {
        return d.title() + (d.getReference() == null ? "" : " n° " + d.getReference()) + " — "
            + d.getVehicle().getCode()
            + (d.getExpiryDate() == null ? "" : ", échéance " + d.getExpiryDate());
    }
}
