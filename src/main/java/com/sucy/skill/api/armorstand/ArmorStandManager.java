package com.sucy.skill.api.armorstand;

import com.sucy.skill.task.ArmorStandTask;
import com.sucy.skill.thread.MainThread;
import org.bukkit.entity.LivingEntity;
import org.jetbrains.annotations.Nullable;

import java.util.Iterator;
import java.util.concurrent.ConcurrentHashMap;

public class ArmorStandManager {

    private static final ConcurrentHashMap<LivingEntity, ArmorStandData> instances = new ConcurrentHashMap<>();

    public static void init() {
        MainThread.register(new ArmorStandTask());
    }

    public static void cleanUp() {
        try {
            instances.values().forEach(ArmorStandData::remove);
            instances.clear();
        } catch (Exception ignored) {

        }
    }

    public static ArmorStandInstance getArmorStand(LivingEntity target, int key) {
        if (!instances.containsKey(target)) {
            return null;
        }
        return instances.get(target).getArmorStands(key);
    }

    @Nullable
    public static ArmorStandData getArmorStandData(LivingEntity entity) {
        return instances.get(entity);
    }

    @Nullable
    public static ArmorStandInstance unregister(LivingEntity target, int key) {
        ArmorStandData data = instances.computeIfAbsent(target, (a) -> new ArmorStandData(target) );
        return data.del(key);
    }

    public static void register(ArmorStandInstance armorStand, LivingEntity target, int key) {
        ArmorStandData data = instances.computeIfAbsent(target, (a) -> new ArmorStandData(target) );
        data.add(armorStand, key);
    }

    public static void tick() {
        Iterator<ArmorStandData> iterator = instances.values().iterator();
        while (iterator.hasNext()) {
            ArmorStandData data = iterator.next();
            if (data.isValid()) {
                data.tick();
            } else {
                data.remove();
                iterator.remove();
            }
        }
    }

    /**
     * 按载体名称主动清理指定目标（玩家）名下的盔甲架。
     *
     * <p>名称对应 {@code ArmorStandCarrier#getDisplayName()}，即组件配置里的「载体名称」
     * 在替换 {@code {player}} 等占位符之后的最终值，需完全一致才命中。</p>
     *
     * <p>只处理 {@code target} 的登记项，不会影响其他玩家；同一名称可能对应该目标下
     * 多个盔甲架，全部清理。载体清理涉及发包，请在主线程调用。</p>
     *
     * @param target 目标实体（盔甲架归属方），null 时不做处理
     * @param name   载体名称，null 或空串时不做处理
     *
     * @return 被清理的盔甲架数量
     */
    public static int cleanUpCarriersByName(@Nullable LivingEntity target, @Nullable String name) {
        if (target == null || name == null || name.isEmpty()) {
            return 0;
        }
        ArmorStandData data = instances.get(target);
        if (data == null) {
            return 0;
        }
        int removed = data.removeByName(name);
        if (data.isEmpty()) {
            // 使用 remove(key, value) 语义，避免并发下误删同一目标新建的登记项
            instances.remove(target, data);
        }
        return removed;
    }
}
