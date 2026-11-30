package com.sucy.skill.api.skills;

import org.bukkit.entity.LivingEntity;
import org.jetbrains.annotations.NotNull;
import org.jetbrains.annotations.Nullable;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

/**
 * SkillAPI-Fix
 * com.sucy.skill.api.skills
 *
 * @author 老廖
 * @since 2024/6/12 6:02
 *
 * <p>每次技能执行创建一个独立实例，供 skill / condition / targeter / mechanic
 * 等组件在本次执行中共享临时数据。
 *
 */
public class SkillContext implements AutoCloseable {

    private static final String CASTER_KEY = "caster";

    /**
     * 全局上下文：按实体 id 存储。
     * <p>未使用 TTL 时行为与旧实现（HashMap + 实体 id 字符串键）完全一致，
     * 默认永不过期。</p>
     */
    private static final ConcurrentHashMap<Integer, GlobalScope> GLOBAL_SCOPES = new ConcurrentHashMap<>();

    /** 过期键的清扫周期（毫秒），仅在全局读写时顺带触发，不额外引入定时任务 */
    private static final long GLOBAL_SWEEP_INTERVAL = 5000L;

    private static volatile long lastGlobalSweep = System.currentTimeMillis();

    /**
     * 单个实体的全局上下文作用域。
     * <p>values 保持原有的 HashMap 语义；expiries 只在组件主动传入 TTL 时才创建，
     * 因此现有调用方没有额外内存与查询开销。</p>
     */
    private static final class GlobalScope {

        private final int entityId;
        private final LivingEntity caster;
        private final HashMap<String, Object> values = new HashMap<>();
        private volatile ConcurrentHashMap<String, Long> expiries;
        /** 最后一次访问时间，预留给后续可选的「作用域空闲过期」 */
        private volatile long lastAccess = System.currentTimeMillis();

        private GlobalScope(final int entityId, final LivingEntity caster) {
            this.entityId = entityId;
            this.caster = caster;
        }

        private boolean isCasterAlive() {
            return caster.isValid() && caster.getEntityId() == entityId;
        }

        private Object get(final String key) {
            final long now = System.currentTimeMillis();
            lastAccess = now;
            final ConcurrentHashMap<String, Long> exp = expiries;
            if (exp != null) {
                final Long deadline = exp.get(key);
                if (deadline != null && deadline <= now && exp.remove(key, deadline)) {
                    values.remove(key);
                    return null;
                }
            }
            return values.get(key);
        }

        private boolean containsKey(final String key) {
            final long now = System.currentTimeMillis();
            lastAccess = now;
            final ConcurrentHashMap<String, Long> exp = expiries;
            if (exp != null) {
                final Long deadline = exp.get(key);
                if (deadline != null && deadline <= now && exp.remove(key, deadline)) {
                    values.remove(key);
                    return false;
                }
            }
            return values.containsKey(key);
        }

        /**
         * @param ttlMillis 小于等于 0 表示永久（与旧行为一致）
         */
        private Object set(final String key, final Object value, final long ttlMillis) {
            final long now = System.currentTimeMillis();
            lastAccess = now;
            if (ttlMillis <= 0L) {
                final ConcurrentHashMap<String, Long> exp = expiries;
                if (exp != null) exp.remove(key);
                return value == null ? values.remove(key) : values.put(key, value);
            }
            if (value == null) {
                final ConcurrentHashMap<String, Long> exp = expiries;
                if (exp != null) exp.remove(key);
                return values.remove(key);
            }
            ConcurrentHashMap<String, Long> exp = expiries;
            if (exp == null) {
                exp = new ConcurrentHashMap<>();
                expiries = exp;
            }
            exp.put(key, now + ttlMillis);
            return values.put(key, value);
        }

        /** 从当前时间重新计算过期时间 */
        private boolean renew(final String key, final long ttlMillis) {
            final long now = System.currentTimeMillis();
            lastAccess = now;
            if (!values.containsKey(key)) return false;
            if (ttlMillis <= 0L) {
                final ConcurrentHashMap<String, Long> exp = expiries;
                if (exp != null) exp.remove(key);
                return true;
            }
            ConcurrentHashMap<String, Long> exp = expiries;
            if (exp == null) {
                exp = new ConcurrentHashMap<>();
                expiries = exp;
            }
            exp.put(key, now + ttlMillis);
            return true;
        }

        /** @return 剩余毫秒；-1 表示不存在或永不过期 */
        private long expireIn(final String key) {
            if (!containsKey(key)) return -1L;
            final ConcurrentHashMap<String, Long> exp = expiries;
            if (exp == null) return -1L;
            final Long deadline = exp.get(key);
            return deadline == null ? -1L : Math.max(0L, deadline - System.currentTimeMillis());
        }

        private void purgeExpired(final long now) {
            final ConcurrentHashMap<String, Long> exp = expiries;
            if (exp == null || exp.isEmpty()) return;
            for (Map.Entry<String, Long> e : exp.entrySet()) {
                final Long deadline = e.getValue();
                if (deadline != null && deadline <= now && exp.remove(e.getKey(), deadline)) {
                    values.remove(e.getKey());
                }
            }
        }
    }

    private static GlobalScope scopeOf(@NotNull final LivingEntity caster) {
        final int entityId = caster.getEntityId();
        final GlobalScope scope = GLOBAL_SCOPES.get(entityId);
        // 实体仍然有效则复用原有数据（与旧行为一致）；仅当旧作用域所属实体已失效
        // （死亡 / 卸载 / 实体 id 被复用）时才重建，避免读到上一个实体的残留数据。
        if (scope == null || !scope.isCasterAlive()) {
            final GlobalScope fresh = new GlobalScope(entityId, caster);
            fresh.values.put(CASTER_KEY, caster);
            GLOBAL_SCOPES.put(entityId, fresh);
            return fresh;
        }
        scope.lastAccess = System.currentTimeMillis();
        return scope;
    }

    /** 顺带清扫（最多每 {@link #GLOBAL_SWEEP_INTERVAL} 毫秒一次），必须在主线程调用 */
    private static void maybeSweepGlobal() {
        if (System.currentTimeMillis() - lastGlobalSweep < GLOBAL_SWEEP_INTERVAL) return;
        sweepAtGlobal();
    }

    /**
     * 立即清扫全局上下文：
     * <ol>
     *     <li>删除已到期的键</li>
     *     <li>删除所属实体已失效（死亡 / 卸载 / id 被复用）的整个作用域</li>
     * </ol>
     * <p>不会影响任何未使用 TTL 且实体仍然有效的既有数据。必须在主线程调用。</p>
     *
     * @return 被移除的作用域数量
     */
    public static int sweepAtGlobal() {
        final long now = System.currentTimeMillis();
        lastGlobalSweep = now;
        if (GLOBAL_SCOPES.isEmpty()) return 0;
        int removed = 0;
        for (Map.Entry<Integer, GlobalScope> entry : GLOBAL_SCOPES.entrySet()) {
            final GlobalScope scope = entry.getValue();
            if (!scope.isCasterAlive()) {
                GLOBAL_SCOPES.remove(entry.getKey(), scope);
                removed++;
                continue;
            }
            scope.purgeExpired(now);
        }
        return removed;
    }

    public static void clearAtContext(final LivingEntity entity) {
        GLOBAL_SCOPES.remove(entity.getEntityId());
    }

    @NotNull
    public static Map<String, Object> getAtContext(@NotNull final LivingEntity caster) {
        return scopeOf(caster).values;
    }

    @Nullable
    public static Object setAtGlobal(final LivingEntity caster, @NotNull String key, @Nullable Object value) {
        final Object old = scopeOf(caster).set(key, value, 0L);
        maybeSweepGlobal();
        return old;
    }

    /**
     * 写入全局上下文并附带过期时间。
     *
     * @param ttlMillis 存活毫秒数，小于等于 0 表示永不过期（等同旧方法）
     */
    @Nullable
    public static Object setAtGlobal(final LivingEntity caster, @NotNull String key, @Nullable Object value,
                                     final long ttlMillis) {
        final Object old = scopeOf(caster).set(key, value, ttlMillis);
        maybeSweepGlobal();
        return old;
    }

    /**
     * 写入全局上下文并附带过期时间。
     *
     * @param ttl 存活时长，小于等于 0 表示永不过期
     */
    @Nullable
    public static Object setAtGlobal(final LivingEntity caster, @NotNull String key, @Nullable Object value,
                                     final long ttl, @NotNull final TimeUnit unit) {
        return setAtGlobal(caster, key, value, toMillis(ttl, unit));
    }

    /** 小于 1 毫秒的正数向上取整为 1 毫秒，避免被当成「永不过期」 */
    private static long toMillis(final long ttl, @NotNull final TimeUnit unit) {
        if (ttl <= 0L) return 0L;
        return Math.max(1L, unit.toMillis(ttl));
    }

    /**
     * 重置全局上下文键的过期时间（值不存在时返回 false）。
     *
     * @param ttlMillis 从现在起算的存活毫秒数，小于等于 0 表示改为永不过期
     */
    public static boolean renewAtGlobal(final LivingEntity caster, @Nullable String key, final long ttlMillis) {
        if (key == null) return false;
        return scopeOf(caster).renew(key, ttlMillis);
    }

    public static boolean renewAtGlobal(final LivingEntity caster, @Nullable String key,
                                        final long ttl, @NotNull final TimeUnit unit) {
        return renewAtGlobal(caster, key, toMillis(ttl, unit));
    }

    /**
     * 查询全局键的剩余存活时间。
     *
     * @return 剩余毫秒；-1 表示键不存在或永不过期
     */
    public static long getAtGlobalExpireIn(final LivingEntity caster, @Nullable String key) {
        if (key == null) return -1L;
        return scopeOf(caster).expireIn(key);
    }

    @Nullable
    public static Object getAtGlobal(final LivingEntity caster, @Nullable String key) {
        if (key == null) return null;
        return scopeOf(caster).get(key);
    }

    public static Object delAtGlobal(final LivingEntity caster, @Nullable String key) {
        if (key == null) return null;
        return scopeOf(caster).set(key, null, 0L);
    }

    public static boolean containsKeyAtGlobal(final LivingEntity caster, @Nullable String key) {
        return scopeOf(caster).containsKey(key);
    }

    @Nullable
    private final SkillContext parent;
    /** 以下三个容器均懒初始化：未使用时不占用任何对象（默认构造零分配） */
    private List<SkillContext> children;
    private List<Runnable> closeCallbacks;
    private HashMap<String, Object> context;
    private final long createdAt = System.currentTimeMillis();
    private volatile boolean closed = false;

    public SkillContext() {
        this(null);
    }

    public SkillContext(@Nullable SkillContext parent) {
        this.parent = parent;
    }

    @SuppressWarnings("unchecked")
    public @NotNull List<Integer> getIntegerList(@NotNull String key) {
        if (context == null) context = new HashMap<>();
        return (List<Integer>) context.computeIfAbsent(key, k -> new ArrayList<Integer>());
    }

    @SuppressWarnings("unchecked")
    public @NotNull List<Integer> delIntegerList(@NotNull String key) {
        if (context == null) return new ArrayList<>();
        Object removed = context.remove(key);
        if (removed instanceof List) {
            return (List<Integer>) removed;
        }
        return new ArrayList<>();
    }

    @Nullable
    public Object set(LivingEntity livingEntity, @NotNull String key, @Nullable Object value, boolean useGlobal) {
        if (useGlobal) {
            return setAtGlobal(livingEntity, key, value);
        }
        if (value == null) {
            return context == null ? null : context.remove(key);
        }
        if (context == null) context = new HashMap<>();
        return context.put(key, value);
    }

    /**
     * 写入带过期时间的全局上下文。
     * <p>仅当 {@code useGlobal} 为 true 时生效；本地上下文随本次执行回收，不支持也不会使用 TTL。</p>
     *
     * @param ttl 存活时长，小于等于 0 表示永不过期
     */
    @Nullable
    public Object set(LivingEntity livingEntity, @NotNull String key, @Nullable Object value, boolean useGlobal,
                      final long ttl, @NotNull final TimeUnit unit) {
        if (useGlobal) {
            return setAtGlobal(livingEntity, key, value, ttl, unit);
        }
        return set(livingEntity, key, value, false);
    }

    @Nullable
    public Object get(LivingEntity livingEntity, @Nullable String key, boolean useGlobal) {
        if (key == null) return null;
        if (useGlobal) {
            return SkillContext.getAtGlobal(livingEntity, key);
        }
        Object v = context == null ? null : context.get(key);
        if (v == null && parent != null) {
            return parent.get(key);
        }
        return v;
    }

    @Nullable
    public Object del(LivingEntity livingEntity, @Nullable String key, boolean useGlobal) {
        if (key == null) return null;
        if (useGlobal) {
            return SkillContext.delAtGlobal(livingEntity, key);
        }
        if (context != null && context.containsKey(key)) {
            return context.remove(key);
        }
        return parent != null ? parent.del(key) : null;
    }

    public boolean containsKey(LivingEntity livingEntity, @NotNull String key, boolean useGlobal) {
        if (useGlobal) return containsKeyAtGlobal(livingEntity, key);
        return (context != null && context.containsKey(key)) || (parent != null && parent.containsKey(key));
    }

    @Nullable
    public Object set(@NotNull String key, @Nullable Object value) {
        if (value == null) {
            return context == null ? null : context.remove(key);
        }
        if (context == null) context = new HashMap<>();
        return context.put(key, value);
    }

    @Nullable
    public Object get(@Nullable String key) {
        if (key == null) return null;
        Object v = context == null ? null : context.get(key);
        if (v == null && parent != null) {
            return parent.get(key);
        }
        return v;
    }

    public Object del(@Nullable String key) {
        if (key == null) return null;
        if (context != null && context.containsKey(key)) {
            return context.remove(key);
        }
        return parent != null ? parent.del(key) : null;
    }

    public boolean containsKey(@Nullable String key) {
        return (context != null && context.containsKey(key))
                || (parent != null && key != null && parent.containsKey(key));
    }

    @Nullable
    public Object getOrDefault(@Nullable String key, @Nullable Object defaultValue) {
        Object v = get(key);
        return v != null || containsKey(key) ? v : defaultValue;
    }

    @SuppressWarnings("unchecked")
    @Nullable
    public <T> T getAs(@NotNull String key, @NotNull Class<T> type) {
        Object v = get(key);
        if (v == null) {
            return null;
        }
        if (type.isInstance(v)) {
            return (T) v;
        }
        return convert(v, type);
    }

    // ========================================================================
    //  五、基础类型便捷读取（含默认值重载）
    // ========================================================================

    @Nullable
    public String getString(@NotNull String key) {
        return getAs(key, String.class);
    }

    @NotNull
    public String getString(@NotNull String key, @NotNull String defaultValue) {
        String v = getString(key);
        return v != null ? v : defaultValue;
    }

    public int     getInt(@NotNull String key)                 { return getInt(key, 0); }
    public int     getInt(@NotNull String key, int def)        { Integer v = getAs(key, Integer.class); return v != null ? v : def; }

    public long    getLong(@NotNull String key)                { return getLong(key, 0L); }
    public long    getLong(@NotNull String key, long def)      { Long v = getAs(key, Long.class); return v != null ? v : def; }

    public double  getDouble(@NotNull String key)              { return getDouble(key, 0.0); }
    public double  getDouble(@NotNull String key, double def)  { Double v = getAs(key, Double.class); return v != null ? v : def; }

    public float   getFloat(@NotNull String key)               { return getFloat(key, 0f); }
    public float   getFloat(@NotNull String key, float def)    { Float v = getAs(key, Float.class); return v != null ? v : def; }

    public boolean getBoolean(@NotNull String key)               { return getBoolean(key, false); }
    public boolean getBoolean(@NotNull String key, boolean def)  { Boolean v = getAs(key, Boolean.class); return v != null ? v : def; }

    public boolean isClosed()           { return closed; }
    public long    getCreatedAt()       { return createdAt; }
    public long    getAgeMillis()       { return System.currentTimeMillis() - createdAt; }

    @Nullable
    public SkillContext getParent() {
        return parent;
    }

    @NotNull
    public SkillContext createChild() {
        if (closed) {
            throw new IllegalStateException("SkillContext is already closed");
        }
        SkillContext child = new SkillContext(this);
        if (children == null) children = new ArrayList<>(2);
        children.add(child);
        return child;
    }

    @NotNull
    public List<SkillContext> getChildren() {
        return children == null ? Collections.<SkillContext>emptyList() : Collections.unmodifiableList(children);
    }

    /** 合并父级与本地数据的独立快照（父在前、子覆盖） */
    @NotNull
    public Map<String, Object> snapshot() {
        Map<String, Object> result = new LinkedHashMap<>();
        if (parent != null) {
            result.putAll(parent.snapshot());
        }
        if (context != null) {
            result.putAll(context);
        }
        return result;
    }

    /** 浅复制本地数据（List / Map 做浅拷贝），不携带父引用 */
    @NotNull
    public SkillContext copy() {
        SkillContext copy = new SkillContext();
        if (context != null && !context.isEmpty()) {
            copy.context = new HashMap<>(Math.max(4, context.size()));
            for (Map.Entry<String, Object> e : context.entrySet()) {
                Object v = e.getValue();
                if (v instanceof List) {
                    copy.context.put(e.getKey(), new ArrayList<>((List<?>) v));
                } else if (v instanceof Map) {
                    copy.context.put(e.getKey(), new HashMap<>((Map<?, ?>) v));
                } else {
                    copy.context.put(e.getKey(), v);
                }
            }
        }
        return copy;
    }

    /**
     * 注册关闭回调。
     * <p>若上下文已关闭，回调会立即执行一次。
     */
    @NotNull
    public SkillContext onClose(@NotNull Runnable callback) {
        if (closed) {
            callback.run();
        } else {
            if (closeCallbacks == null) closeCallbacks = new ArrayList<>(2);
            closeCallbacks.add(callback);
        }
        return this;
    }

    @Override
    public void close() {
        if (closed) return;
        closed = true;

        // 1. 关闭子上下文
        if (children != null) {
            for (SkillContext child : new ArrayList<>(children)) {
                try { child.close(); } catch (Throwable t) { t.printStackTrace(); }
            }
            children.clear();
            children = null;
        }

        // 2. 执行回调
        if (closeCallbacks != null) {
            for (Runnable cb : closeCallbacks) {
                try { cb.run(); } catch (Throwable t) { t.printStackTrace(); }
            }
            closeCallbacks.clear();
            closeCallbacks = null;
        }

        // 3. 清理本地数据
        if (context != null) {
            context.clear();
            context = null;
        }
    }

    @SuppressWarnings("unchecked")
    @Nullable
    private static <T> T convert(@NotNull Object v, @NotNull Class<T> type) {
        try {
            if (type == String.class) {
                return (T) String.valueOf(v);
            }
            if (v instanceof Number) {
                Number n = (Number) v;
                if (type == Integer.class) return (T) Integer.valueOf(n.intValue());
                if (type == Long.class)    return (T) Long.valueOf(n.longValue());
                if (type == Double.class)  return (T) Double.valueOf(n.doubleValue());
                if (type == Float.class)   return (T) Float.valueOf(n.floatValue());
                if (type == Short.class)   return (T) Short.valueOf(n.shortValue());
                if (type == Byte.class)    return (T) Byte.valueOf(n.byteValue());
            }
            if (v instanceof String) {
                String s = ((String) v).trim();
                if (type == Integer.class) return (T) Integer.valueOf(s);
                if (type == Long.class)    return (T) Long.valueOf(s);
                if (type == Double.class)  return (T) Double.valueOf(s);
                if (type == Float.class)   return (T) Float.valueOf(s);
                if (type == Boolean.class) return (T) Boolean.valueOf(s);
                if (type == Short.class)   return (T) Short.valueOf(s);
                if (type == Byte.class)    return (T) Byte.valueOf(s);
            }
            return null;
        } catch (Exception e) {
            return null;
        }
    }

}
