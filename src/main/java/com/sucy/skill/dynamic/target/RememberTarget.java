/**
 * SkillAPI
 * com.sucy.target.dynamic.skill.RememberTarget
 *
 * The MIT License (MIT)
 *
 * Copyright (c) 2014 Steven Sucy
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software") to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */
package com.sucy.skill.dynamic.target;

import com.google.common.collect.ImmutableList;
import com.sucy.skill.api.skills.SkillContext;
import com.sucy.skill.dynamic.DynamicSkill;
import org.bukkit.entity.LivingEntity;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;

/**
 * Applies a flag to each target
 */
public class RememberTarget extends TargetComponent {
    private static final String KEY = "key";

    /** {@inheritDoc} */
    @Override
    List<LivingEntity> getTargets(final SkillContext context, final LivingEntity caster, final int level, final List<LivingEntity> targets) {
        return remember(context, caster, settings.getString(KEY));
    }

    public List<LivingEntity> remember(final SkillContext context, final LivingEntity caster, final String key) {
        return remember(context, caster, key, this.useGlobalContext);
    }

    /**
     * 读取保存的目标列表，并剔除已失效（死亡 / 被移除 / 跨世界卸载）的目标。
     * <p>存在失效目标时会回写清理后的列表（全局层保留剩余期限）；全部失效时直接移除该键。</p>
     *
     * @param useGlobal 是否读取全局上下文
     *
     * @return 仍然有效的目标列表，没有时返回空列表
     */
    public static List<LivingEntity> remember(final SkillContext context, final LivingEntity caster,
                                              final String key, final boolean useGlobal) {
        final Object data = context.get(caster, key, useGlobal);
        if (!(data instanceof List)) {
            return ImmutableList.of();
        }
        //noinspection unchecked - proper skill setup should cause this to work
        final List<LivingEntity> stored = (List<LivingEntity>) data;
        final int size = stored.size();
        if (size == 0) {
            return ImmutableList.of();
        }

        // 全部有效时不产生任何额外对象
        List<LivingEntity> alive = null;
        for (int i = 0; i < size; i++) {
            final LivingEntity element = stored.get(i);
            final boolean valid = element != null
                    && element.isValid()
                    && !element.isDead();
            if (!valid && alive == null) {
                alive = new ArrayList<>(size);
                for (int j = 0; j < i; j++) {
                    alive.add(stored.get(j));
                }
            } else if (valid && alive != null) {
                alive.add(element);
            }
        }
        if (alive == null) {
            return stored;
        }
        if (alive.isEmpty()) {
            // 全部失效：直接移除保存的记录
            context.del(caster, key, useGlobal);
            return ImmutableList.of();
        }
        if (useGlobal) {
            // 回写时按剩余期限续存，-1 表示原本就是永久
            final long remaining = SkillContext.getAtGlobalExpireIn(caster, key);
            context.set(caster, key, alive, true, remaining, TimeUnit.MILLISECONDS);
        } else {
            context.set(caster, key, alive, false);
        }
        return alive;
    }

    @Override
    public String getKey() {
        return "remember";
    }
}
