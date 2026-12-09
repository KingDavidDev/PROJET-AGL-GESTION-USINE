/*==============================================================*/
/* Nom de SGBD :  MySQL 5.0                                     */
/* Date de création :  09/12/2026 11:59:32                      */
/*==============================================================*/


drop table if exists ACHETER;

drop table if exists ATELIER;

drop table if exists COMPOSER;

drop table if exists CONSOMMER;

drop table if exists DATE_ACHAT;

drop table if exists EFFECTUER;

drop table if exists EQUIPE;

drop table if exists FOURNIR;

drop table if exists FOURNISSEUR;

drop table if exists INCIDENT;

drop table if exists INTERVENTION;

drop table if exists LIGNE_FABRICATION;

drop table if exists LOT_PRODUCTION;

drop table if exists MACHINE;

drop table if exists OPERATEUR;

drop table if exists PIECE;

drop table if exists PRODUIT;

drop table if exists TRAVAILLER;

drop table if exists TYPE_INCIDENT;

drop table if exists UTILISATEUR;

/*==============================================================*/
/* Table : ACHETER                                              */
/*==============================================================*/
create table ACHETER
(
   REFPIECE             varchar(20) not null,
   CODEFOURNISSEUR      varchar(10) not null,
   DATEACHAT            date not null,
   PRIXACHAT            decimal(12,2) not null,
   QUANTITEACHETEE      int not null,
   primary key (REFPIECE, CODEFOURNISSEUR, DATEACHAT)
);

/*==============================================================*/
/* Table : ATELIER                                              */
/*==============================================================*/
create table ATELIER
(
   NUMATELIER           int not null auto_increment,
   MATRICULE_RESPONSABLE varchar(15) not null,
   LIBELLEATELIER       varchar(80) not null,
   primary key (NUMATELIER),
   unique (MATRICULE_RESPONSABLE)
);

/*==============================================================*/
/* Table : COMPOSER                                             */
/*==============================================================*/
create table COMPOSER
(
   REFPIECE_COMPOSEE    varchar(20) not null,
   REFPIECE_COMPOSANT   varchar(20) not null,
   QUANTITECOMPOSANT    int not null,
   primary key (REFPIECE_COMPOSEE, REFPIECE_COMPOSANT)
);

/*==============================================================*/
/* Table : CONSOMMER                                            */
/*==============================================================*/
create table CONSOMMER
(
   NUMINTERVENTION      int not null,
   REFPIECE             varchar(20) not null,
   QUANTITECONSOMMEE    int not null,
   primary key (NUMINTERVENTION, REFPIECE)
);

/*==============================================================*/
/* Table : DATE_ACHAT                                           */
/*==============================================================*/
create table DATE_ACHAT
(
   DATEACHAT            date not null,
   primary key (DATEACHAT)
);

/*==============================================================*/
/* Table : EFFECTUER                                            */
/*==============================================================*/
create table EFFECTUER
(
   NUMINTERVENTION      int not null,
   MATRICULE            varchar(15) not null,
   primary key (NUMINTERVENTION, MATRICULE)
);

/*==============================================================*/
/* Table : EQUIPE                                               */
/*==============================================================*/
create table EQUIPE
(
   NUMEQUIPE            int not null auto_increment,
   MATRICULE_RESPONSABLE varchar(15),
   LIBELLEEQUIPE        varchar(80) not null,
   primary key (NUMEQUIPE)
);

/*==============================================================*/
/* Table : FOURNIR                                              */
/*==============================================================*/
create table FOURNIR
(
   REFPIECE             varchar(20) not null,
   CODEFOURNISSEUR      varchar(10) not null,
   primary key (REFPIECE, CODEFOURNISSEUR)
);

/*==============================================================*/
/* Table : FOURNISSEUR                                          */
/*==============================================================*/
create table FOURNISSEUR
(
   CODEFOURNISSEUR      varchar(10) not null,
   RAISONSOCIALE        varchar(100) not null,
   ADRESSE              varchar(200),
   TELEPHONE            varchar(25),
   primary key (CODEFOURNISSEUR)
);

/*==============================================================*/
/* Table : INCIDENT                                             */
/*==============================================================*/
create table INCIDENT
(
   NUMINCIDENT          int not null auto_increment,
   NUMLOT               varchar(30) not null,
   CODETYPE             varchar(10) not null,
   DATEINCIDENT         datetime not null,
   TEMPSARRET           int not null,
   DESCRIPTIONINCIDENT  varchar(500),
   primary key (NUMINCIDENT)
);

/*==============================================================*/
/* Table : INTERVENTION                                         */
/*==============================================================*/
create table INTERVENTION
(
   NUMINTERVENTION      int not null auto_increment,
   NUMMACHINE           int not null,
   DATEHEUREDEBUT       datetime not null,
   DUREE                int not null,
   TYPEMAINTENANCE      varchar(20) not null,
   STATUTINTERVENTION   varchar(20) not null,
   DESCRIPTION          varchar(1000),
   primary key (NUMINTERVENTION)
);

/*==============================================================*/
/* Table : LIGNE_FABRICATION                                    */
/*==============================================================*/
create table LIGNE_FABRICATION
(
   NUMLIGNE             int not null auto_increment,
   NUMATELIER           int not null,
   LIBELLELIGNE         varchar(80) not null,
   NBOPERATEURSNECESSAIRES int not null,
   primary key (NUMLIGNE)
);

/*==============================================================*/
/* Table : LOT_PRODUCTION                                       */
/*==============================================================*/
create table LOT_PRODUCTION
(
   NUMLOT               varchar(30) not null,
   NUMLIGNE             int not null,
   REFPRODUIT           varchar(20) not null,
   DATEPRODUCTION       date not null,
   QUANTITEPRODUITE     int not null,
   OBSERVATION          varchar(500),
   primary key (NUMLOT)
);

/*==============================================================*/
/* Table : MACHINE                                              */
/*==============================================================*/
create table MACHINE
(
   NUMMACHINE           int not null auto_increment,
   NUMLIGNE             int not null,
   CODEMACHINE          varchar(20) not null,
   DESIGNATIONMACHINE   varchar(100) not null,
   MARQUE               varchar(60),
   DATEMISESERVICE      date,
   ETATMACHINE          varchar(20) not null,
   primary key (NUMMACHINE)
);

/*==============================================================*/
/* Table : OPERATEUR                                            */
/*==============================================================*/
create table OPERATEUR
(
   MATRICULE            varchar(15) not null,
   NUMEQUIPE            int not null,
   NOMOPERATEUR         varchar(60) not null,
   PRENOMOPERATEUR      varchar(80) not null,
   DATEENTREE           date not null,
   primary key (MATRICULE)
);

/*==============================================================*/
/* Table : PIECE                                                */
/*==============================================================*/
create table PIECE
(
   REFPIECE             varchar(20) not null,
   LIBELLEPIECE         varchar(100) not null,
   PRIXUNITAIREHT       decimal(12,2) not null,
   QTESTOCKPIECE        int not null,
   SEUILALERTE          int not null,
   primary key (REFPIECE)
);

/*==============================================================*/
/* Table : PRODUIT                                              */
/*==============================================================*/
create table PRODUIT
(
   REFPRODUIT           varchar(20) not null,
   DESIGNATIONPRODUIT   varchar(100) not null,
   PRIXVENTEUNITAIRE    decimal(12,2) not null,
   QTESTOCKPRODUIT      int not null,
   primary key (REFPRODUIT)
);

/*==============================================================*/
/* Table : TRAVAILLER                                           */
/*==============================================================*/
create table TRAVAILLER
(
   NUMLOT               varchar(30) not null,
   MATRICULE            varchar(15) not null,
   primary key (NUMLOT, MATRICULE)
);

/*==============================================================*/
/* Table : TYPE_INCIDENT                                        */
/*==============================================================*/
create table TYPE_INCIDENT
(
   CODETYPE             varchar(10) not null,
   LIBELLETYPE          varchar(80) not null,
   primary key (CODETYPE)
);

/*==============================================================*/
/* Table : UTILISATEUR                                          */
/*==============================================================*/
create table UTILISATEUR
(
   IDUTILISATEUR        int not null auto_increment,
   MATRICULE            varchar(15),
   LOGIN                varchar(40) not null,
   MOTDEPASSE           varchar(200) not null,
   NOMCOMPLET           varchar(100) not null,
   ROLE                 varchar(20) not null,
   ACTIF                bool not null,
   primary key (IDUTILISATEUR),
   unique (LOGIN)
);

alter table ACHETER add constraint FK_ACHETER foreign key (REFPIECE)
      references PIECE (REFPIECE) on delete restrict on update restrict;

alter table ACHETER add constraint FK_ACHETER2 foreign key (CODEFOURNISSEUR)
      references FOURNISSEUR (CODEFOURNISSEUR) on delete restrict on update restrict;

alter table ACHETER add constraint FK_ACHETER3 foreign key (DATEACHAT)
      references DATE_ACHAT (DATEACHAT) on delete restrict on update restrict;

alter table ATELIER add constraint FK_DIRIGER foreign key (MATRICULE_RESPONSABLE)
      references OPERATEUR (MATRICULE) on delete restrict on update restrict;

alter table COMPOSER add constraint FK_COMPOSER foreign key (REFPIECE_COMPOSEE)
      references PIECE (REFPIECE) on delete restrict on update restrict;

alter table COMPOSER add constraint FK_COMPOSER2 foreign key (REFPIECE_COMPOSANT)
      references PIECE (REFPIECE) on delete restrict on update restrict;

alter table CONSOMMER add constraint FK_CONSOMMER foreign key (NUMINTERVENTION)
      references INTERVENTION (NUMINTERVENTION) on delete restrict on update restrict;

alter table CONSOMMER add constraint FK_CONSOMMER2 foreign key (REFPIECE)
      references PIECE (REFPIECE) on delete restrict on update restrict;

alter table EFFECTUER add constraint FK_EFFECTUER foreign key (NUMINTERVENTION)
      references INTERVENTION (NUMINTERVENTION) on delete restrict on update restrict;

alter table EFFECTUER add constraint FK_EFFECTUER2 foreign key (MATRICULE)
      references OPERATEUR (MATRICULE) on delete restrict on update restrict;

alter table EQUIPE add constraint FK_ENCADRER foreign key (MATRICULE_RESPONSABLE)
      references OPERATEUR (MATRICULE) on delete restrict on update restrict;

alter table FOURNIR add constraint FK_FOURNIR foreign key (REFPIECE)
      references PIECE (REFPIECE) on delete restrict on update restrict;

alter table FOURNIR add constraint FK_FOURNIR2 foreign key (CODEFOURNISSEUR)
      references FOURNISSEUR (CODEFOURNISSEUR) on delete restrict on update restrict;

alter table INCIDENT add constraint FK_CONCERNER foreign key (NUMLOT)
      references LOT_PRODUCTION (NUMLOT) on delete restrict on update restrict;

alter table INCIDENT add constraint FK_ETRE_DE_TYPE foreign key (CODETYPE)
      references TYPE_INCIDENT (CODETYPE) on delete restrict on update restrict;

alter table INTERVENTION add constraint FK_PORTER_SUR foreign key (NUMMACHINE)
      references MACHINE (NUMMACHINE) on delete restrict on update restrict;

alter table LIGNE_FABRICATION add constraint FK_COMPORTER foreign key (NUMATELIER)
      references ATELIER (NUMATELIER) on delete restrict on update restrict;

alter table LOT_PRODUCTION add constraint FK_PRODUIRE_SUR foreign key (NUMLIGNE)
      references LIGNE_FABRICATION (NUMLIGNE) on delete restrict on update restrict;

alter table LOT_PRODUCTION add constraint FK_FABRIQUER foreign key (REFPRODUIT)
      references PRODUIT (REFPRODUIT) on delete restrict on update restrict;

alter table MACHINE add constraint FK_CONSTITUER foreign key (NUMLIGNE)
      references LIGNE_FABRICATION (NUMLIGNE) on delete restrict on update restrict;

alter table OPERATEUR add constraint FK_APPARTENIR foreign key (NUMEQUIPE)
      references EQUIPE (NUMEQUIPE) on delete restrict on update restrict;

alter table TRAVAILLER add constraint FK_TRAVAILLER foreign key (NUMLOT)
      references LOT_PRODUCTION (NUMLOT) on delete restrict on update restrict;

alter table TRAVAILLER add constraint FK_TRAVAILLER2 foreign key (MATRICULE)
      references OPERATEUR (MATRICULE) on delete restrict on update restrict;

alter table UTILISATEUR add constraint FK_CORRESPONDRE foreign key (MATRICULE)
      references OPERATEUR (MATRICULE) on delete restrict on update restrict;

