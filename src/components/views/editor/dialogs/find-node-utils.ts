export interface FindNodeCandidate {
    id: string
    name: string
}

export interface FindNodeMatches {
    matches: FindNodeCandidate[]
    total: number
}

export const MAX_FIND_NODE_RESULTS = 50

export function findNodeMatches(
    candidates: FindNodeCandidate[],
    query: string,
    limit = MAX_FIND_NODE_RESULTS
): FindNodeMatches {
    const normalizedQuery = query.trim().toLocaleLowerCase()

    if (!normalizedQuery) {
        return {
            matches: candidates.slice(0, limit),
            total: candidates.length,
        }
    }

    const exactMatches: FindNodeCandidate[] = []
    const prefixMatches: FindNodeCandidate[] = []
    const substringMatches: FindNodeCandidate[] = []

    for (const candidate of candidates) {
        const normalizedName = candidate.name.toLocaleLowerCase()

        if (normalizedName === normalizedQuery) {
            exactMatches.push(candidate)
        } else if (normalizedName.startsWith(normalizedQuery)) {
            prefixMatches.push(candidate)
        } else if (normalizedName.includes(normalizedQuery)) {
            substringMatches.push(candidate)
        }
    }

    const allMatches = [...exactMatches, ...prefixMatches, ...substringMatches]

    return {
        matches: allMatches.slice(0, limit),
        total: allMatches.length,
    }
}
