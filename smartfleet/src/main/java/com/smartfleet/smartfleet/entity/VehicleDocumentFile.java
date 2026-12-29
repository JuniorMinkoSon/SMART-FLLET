package com.smartfleet.smartfleet.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * Contenu du fichier joint à un document.
 *
 * <p>Gardé en base et non sur le disque : celui du serveur en ligne est recréé à
 * chaque déploiement, et la sauvegarde de la base emporte ainsi les fichiers.
 */
@Entity
@Table(name = "vehicle_document_files")
@Getter
@NoArgsConstructor
public class VehicleDocumentFile {

    @Id
    @Column(name = "document_id")
    private String documentId;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @MapsId
    @JoinColumn(name = "document_id", foreignKey = @ForeignKey(name = "fk_vehicle_document_files_document"))
    private VehicleDocument document;

    @JdbcTypeCode(SqlTypes.LONG32VARBINARY)
    @Column(nullable = false)
    private byte[] content;

    public VehicleDocumentFile(VehicleDocument document, byte[] content) {
        this.document = document;
        this.content = content;
    }
}
