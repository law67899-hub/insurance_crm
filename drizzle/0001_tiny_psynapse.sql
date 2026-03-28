CREATE TABLE `attachments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`entityType` enum('policy','claimRecord') NOT NULL,
	`entityId` int NOT NULL,
	`fileName` varchar(255) NOT NULL,
	`fileUrl` text NOT NULL,
	`fileKey` text NOT NULL,
	`mimeType` varchar(100),
	`fileSize` int,
	`uploadedBy` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `attachments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `calendarAuthorizations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`provider` enum('google','outlook') NOT NULL,
	`accessToken` text NOT NULL,
	`refreshToken` text,
	`tokenExpiry` timestamp,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `calendarAuthorizations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `claimRecords` (
	`id` int AUTO_INCREMENT NOT NULL,
	`clientId` int NOT NULL,
	`policyId` int,
	`visitDate` date NOT NULL,
	`diseaseName` varchar(200),
	`surgeryName` varchar(200),
	`medicalExpense` decimal(12,2),
	`hospital` varchar(200),
	`claimAmount` decimal(12,2),
	`claimStatus` enum('pending','approved','rejected','paid') NOT NULL DEFAULT 'pending',
	`notes` longtext,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `claimRecords_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `clients` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`name` varchar(100) NOT NULL,
	`phone` varchar(20),
	`email` varchar(320),
	`address` text,
	`birthDate` date,
	`idNumber` varchar(50),
	`occupation` varchar(100),
	`company` varchar(100),
	`annualIncome` decimal(12,2),
	`interests` text,
	`healthStatus` text,
	`existingDiseases` text,
	`allergies` text,
	`notes` longtext,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `clients_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `familyRelations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`primaryClientId` int NOT NULL,
	`relatedClientId` int NOT NULL,
	`relationship` enum('spouse','child','parent','sibling','grandparent','grandchild','other') NOT NULL,
	`notes` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `familyRelations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `policies` (
	`id` int AUTO_INCREMENT NOT NULL,
	`clientId` int NOT NULL,
	`policyType` enum('life','property') NOT NULL,
	`insuranceCompany` varchar(100) NOT NULL,
	`policyNumber` varchar(100) NOT NULL,
	`mainCoverageType` varchar(100) NOT NULL,
	`additionalCoverages` text,
	`term` int,
	`paymentFrequency` enum('annual','semiannual','quarterly','monthly') NOT NULL,
	`premium` decimal(12,2) NOT NULL,
	`deathBeneficiary` varchar(200),
	`policyValue` decimal(12,2),
	`issueDate` date,
	`expiryDate` date,
	`nextPaymentDate` date,
	`status` enum('active','inactive','lapsed','expired') NOT NULL DEFAULT 'active',
	`notes` longtext,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `policies_id` PRIMARY KEY(`id`),
	CONSTRAINT `policies_policyNumber_unique` UNIQUE(`policyNumber`)
);
--> statement-breakpoint
CREATE TABLE `reminders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`reminderType` enum('policy_expiry','premium_payment','schedule') NOT NULL,
	`entityType` enum('policy','schedule') NOT NULL,
	`entityId` int NOT NULL,
	`title` varchar(200) NOT NULL,
	`description` longtext,
	`reminderDate` date NOT NULL,
	`status` enum('pending','sent','dismissed') NOT NULL DEFAULT 'pending',
	`notificationMethod` enum('email','inApp') NOT NULL DEFAULT 'inApp',
	`sentAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `reminders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `schedules` (
	`id` int AUTO_INCREMENT NOT NULL,
	`clientId` int NOT NULL,
	`userId` int NOT NULL,
	`title` varchar(200) NOT NULL,
	`description` longtext,
	`startTime` timestamp NOT NULL,
	`endTime` timestamp,
	`scheduleType` enum('meeting','call','visit','review','other') NOT NULL DEFAULT 'meeting',
	`status` enum('scheduled','completed','cancelled') NOT NULL DEFAULT 'scheduled',
	`googleCalendarEventId` varchar(255),
	`outlookCalendarEventId` varchar(255),
	`notes` longtext,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `schedules_id` PRIMARY KEY(`id`)
);
