interface SettingsSubpageProps {
    title: string
    description: React.ReactNode
    /** Buttons on the right of the header. */
    actions?: React.ReactNode
    children: React.ReactNode
}

/** Header and width shared by the Settings pages that hold working tools (AI keys, Credits & usage). */
export function SettingsSubpage({ title, description, actions, children }: SettingsSubpageProps) {
    return (
        <div className="mx-auto w-full max-w-[1120px] space-y-6 pb-6 text-[#20242b] md:space-y-7">
            <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-[26px] font-semibold tracking-[-0.04em] text-[#20242b] sm:text-[30px]">{title}</h1>
                    <p className="mt-2 max-w-[650px] text-sm leading-6 text-muted-foreground">{description}</p>
                </div>
                {actions}
            </header>
            {children}
        </div>
    )
}
