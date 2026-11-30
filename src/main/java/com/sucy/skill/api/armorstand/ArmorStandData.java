package com.sucy.skill.api.armorstand;

import org.bukkit.World;
import org.bukkit.entity.LivingEntity;
import org.jetbrains.annotations.Nullable;

import java.util.Collection;
import java.util.Iterator;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

public class ArmorStandData {
    private final ConcurrentHashMap<Integer, ArmorStandInstance> armorStands = new ConcurrentHashMap<>();
    private final LivingEntity target;

    /**
     * 初始化时记录目标所在世界，用于检测目标跨世界后清理。
     * 使用世界 UUID 而不是 World 引用，避免世界被卸载后引用失效。
     */
    private final UUID originWorldId;

    /**
     * @param target target of the armor stands
     */
    public ArmorStandData(LivingEntity target) {
        this.target = target;
        World world = target.getWorld();
        this.originWorldId = world == null ? null : world.getUID();
    }

    /**
     * @return 初始化时记录的世界 UUID；初始化时目标没有世界则为 null
     */
    @Nullable
    public UUID getOriginWorldId() {
        return originWorldId;
    }

    /**
     * 目标是否仍停留在初始化时记录的世界。
     *
     * <p>记录失败（初始化时没有世界）时视为未离开，避免误清理。</p>
     *
     * @return true 表示目标还在原世界
     */
    public boolean isInOriginWorld() {
        if (originWorldId == null) {
            return true;
        }
        World world = target.getWorld();
        return world != null && originWorldId.equals(world.getUID());
    }

    public boolean isValid() {
        return !armorStands.isEmpty() && target.isValid() && isInOriginWorld();
    }

    /**
     * @return 当前是否已没有任何盔甲架
     */
    public boolean isEmpty() {
        return armorStands.isEmpty();
    }

    /**
     * Fetches an active armor stand by key
     *
     * @param key armor stand key
     *
     * @return active armor stand or null if not found
     */
    public ArmorStandInstance getArmorStands(int key) {
        return armorStands.get(key);
    }

    public Collection<ArmorStandInstance> getArmorStandInstances() {
        return armorStands.values();
    }

    @Nullable
    public ArmorStandInstance del(int key) {
        return armorStands.remove(key);
    }


    public void add(ArmorStandInstance armorStand, int key) {

        armorStands.put(key, armorStand);
    }

    /**
     * Ticks each armor stand for the target
     */
    public void tick() {
        Iterator<ArmorStandInstance> iterator = armorStands.values().iterator();
        while (iterator.hasNext()) {
            ArmorStandInstance armorStand = iterator.next();
            if (armorStand.isValid()) {
                armorStand.tick();
            } else {
                armorStand.remove();
                iterator.remove();
            }
        }
    }

    /**
     * 移除该目标下所有载体名称匹配的盔甲架。
     *
     * @param name 载体显示名（对应 ArmorStandCarrier#getDisplayName）
     *
     * @return 被移除的数量
     */
    public int removeByName(@Nullable String name) {
        if (name == null) {
            return 0;
        }
        int removed = 0;
        Iterator<Map.Entry<Integer, ArmorStandInstance>> iterator = armorStands.entrySet().iterator();
        while (iterator.hasNext()) {
            ArmorStandInstance instance = iterator.next().getValue();
            if (name.equals(instance.getCarrierName())) {
                instance.remove();
                iterator.remove();
                removed++;
            }
        }
        return removed;
    }

    /**
     * Removes and unregisters all armor stands for this target
     */
    public void remove() {
        armorStands.values().forEach(ArmorStandInstance::remove);
        armorStands.clear();

    }
}
