import com.github.jengelman.gradle.plugins.shadow.tasks.ShadowJar


plugins {
    id("java")
    id("com.github.johnrengelman.shadow") version "7.1.2"
    id("org.jetbrains.kotlin.jvm") version "1.9.0"
    `maven-publish`
}

repositories {
    mavenLocal()
    mavenCentral()
    maven("https://oss.sonatype.org/content/repositories/snapshots")
    maven("https://repo.tabooproject.org/repository/releases")
    maven("https://repo.extendedclip.com/content/repositories/placeholderapi/")
    maven("https://repo.codemc.org/repository/maven-public")
    maven("https://repo.rosewooddev.io/repository/public/")
    maven("https://repo.opencollab.dev/maven-snapshots/")
    maven("https://jitpack.io")
    maven {
        url = uri("https://mvn.lumine.io/repository/maven-public/")
    }
    maven {
        url = uri("http://192.168.1.147:8081/repository/maven-public")
        isAllowInsecureProtocol = true
    }
}

apply<JavaPlugin>()
apply(plugin = "org.jetbrains.kotlin.jvm")
apply(plugin = "maven-publish")


java {
    withSourcesJar()
    sourceCompatibility = JavaVersion.VERSION_1_8
    targetCompatibility = JavaVersion.VERSION_1_8
}



tasks {
    withType<JavaCompile> {
        options.encoding = "UTF-8"
    }
    withType<ShadowJar> {
     //   this.archiveFileName.set("${rootProject.name}-${rootProject.version}.jar")
        archiveClassifier.set("")
        exclude("META-INF/maven/**")
        exclude("META-INF/tf/**")
        exclude("module-info.java")
        // hikari
        relocate("com.zaxxer.hikari", "com.zaxxer.hikari_4_0_3_skillapi")
    }

    build {
        dependsOn(shadowJar)
    }

}


dependencies {
    compileOnly(kotlin("stdlib"))

    implementation("com.zaxxer:HikariCP:4.0.3") {
        exclude("org.slf4j", "slf4j-api")
    }

    implementation("com.alibaba.fastjson2:fastjson2:2.0.31")

    compileOnly("me.neon.libs:NeonLibs:1.0.1.6-local")
    compileOnly("me.neon.flash:NeonFlash:1.0.1-SNAPSHOT-local")
    compileOnly("me.neon.core:NeonECore:1.2.6-SNAPSHOT-local")
    compileOnly("ink.ptms.adyeshach:all:2.0.0-snapshot-1")
    compileOnly("ink.ptms.chemdah:api:1.1.0")

    compileOnly(kotlin("stdlib"))

    // Libraries
    compileOnly(fileTree("lib"))
    compileOnly(fileTree("libs"))


}

val publishVersion: String = if (project.hasProperty("build")) {
    val buildValue = project.findProperty("build").toString()
    if (buildValue.startsWith("task ")) version.toString() else "${version}-${buildValue}"
} else {
    version.toString()
}
val shortPublishTasks = setOf("publishNexus", "publishLocal")

publishing {

    publications {
        create<MavenPublication>("maven") {
            artifactId = project.name
            groupId = project.group.toString()
            version = publishVersion
            artifact(tasks.shadowJar)
        }
        create<MavenPublication>("mavenLocal") {
            artifactId = project.name
            groupId = project.group.toString()
            version = "${publishVersion}-local"
            artifact(tasks.shadowJar)
        }
    }
    repositories {
        maven {
            name = "nexus"
            url = uri("http://192.168.1.147:8081/repository/maven-snapshots/")
            isAllowInsecureProtocol = true
            credentials {
                username = "neonstudio"
                password = "866689"
            }
        }
    }
}
// 隐藏 Gradle 自动生成的一堆发布任务，任务列表只保留下面两个短命令
tasks.matching {
    (it.name.startsWith("publish") || it.name.startsWith("generatePom") || it.name.startsWith("generateMetadata")) &&
            it.name !in shortPublishTasks
}.configureEach {
    group = null
}

tasks.matching {
    it.name in setOf(
        "publish",
        "publishToMavenLocal",
        "publishAllPublicationsToNexusRepository",
        "publishAllPublicationsToMavenLocalRepository",
        "publishMavenPublicationToMavenLocal",
        "publishMavenPublicationToMavenLocalRepository",
        "publishMavenLocalPublicationToNexusRepository"
    )
}.configureEach {
    enabled = false
}

tasks.register("publishNexus") {
    group = "publishing"
    description = "发布到远端仓库（版本不带 -local）"
    dependsOn("publishMavenPublicationToNexusRepository")
    doFirst { println("> Apply \"${project.group}:${project.name}:$publishVersion\"") }
}

tasks.register("publishLocal") {
    group = "publishing"
    description = "发布到本地仓库（版本必须带 -local）"
    dependsOn("publishMavenLocalPublicationToMavenLocal")
    doFirst { println("> Apply \"${project.group}:${project.name}:${publishVersion}-local\"") }
}

